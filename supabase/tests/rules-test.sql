-- Tests the database rules (row level security) and the audit log.
-- Run in Supabase SQL Editor (or via the Supabase MCP). It acts as several signed-in people, checks what
-- each can see and change, then throws "ALL RULE TESTS PASSED" on purpose so every test row is rolled back.
-- Any other error message names the check that failed. Synthetic emails only.
do $$
declare
  n int; ok boolean; rnd uuid; cand uuid; tpl uuid; iv_b uuid; iv_c uuid; builtin uuid;

begin
  -- ----- setup, as the database owner -----
  insert into allowed_users (email, display_name, is_admin, is_interviewer) values
    ('t-admin@example.test', 'T Admin', true, true),
    ('t-bina@example.test', 'T Bina', false, true),
    ('t-chan@example.test', 'T Chan', false, true),
    ('t-viewer@example.test', 'T Viewer', true, false);
  insert into templates (name, content, source, checked) values ('T template', '{}', 'manual', true) returning id into tpl;
  select id into builtin from templates where source = 'builtin';
  insert into rounds (name, template_id, template_snapshot) values ('T round', tpl, '{}') returning id into rnd;
  insert into candidates (round_id, number, name) values (rnd, 1, 'T Candidate') returning id into cand;

  -- helper: become a signed-in person
  -- (set_config with is_local = true lasts until the end of this transaction)

  -- ----- 1. a stranger sees nothing -----
  perform set_config('request.jwt.claims', '{"email":"t-stranger@example.test"}', true);
  set local role authenticated;
  select count(*) into n from rounds; if n <> 0 then raise exception 'FAIL 1a: stranger sees rounds'; end if;
  select count(*) into n from candidates; if n <> 0 then raise exception 'FAIL 1b: stranger sees candidates'; end if;
  select count(*) into n from allowed_users; if n <> 0 then raise exception 'FAIL 1c: stranger sees team'; end if;
  select count(*) into n from templates; if n <> 0 then raise exception 'FAIL 1d: stranger sees templates'; end if;
  begin insert into rounds (name, template_snapshot) values ('x', '{}'); raise exception 'FAIL 1e: stranger created a round';
  exception when insufficient_privilege then null; end;
  reset role;

  -- ----- 2. Bina starts her interview; cannot create one in Chan's name -----
  perform set_config('request.jwt.claims', '{"email":"t-bina@example.test"}', true);
  set local role authenticated;
  insert into interviews (candidate_id, interviewer_email, interviewer_name) values (cand, 't-bina@example.test', 'T Bina') returning id into iv_b;
  begin insert into interviews (candidate_id, interviewer_email, interviewer_name) values (cand, 't-chan@example.test', 'fake');
    raise exception 'FAIL 2a: Bina created an interview as Chan';
  exception when insufficient_privilege then null; end;
  update interviews set ratings = '{"A1":4}', status = 'in_progress' where id = iv_b;
  get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL 2b: Bina cannot update her own interview'; end if;
  reset role;
  -- moving between stages during a live interview updates current_stage often; it must not flood the audit log
  select count(*) into n from audit_log where row_id = iv_b::text;
  update interviews set current_stage = 2 where id = iv_b;
  if (select count(*) from audit_log where row_id = iv_b::text) <> n then raise exception 'FAIL 2c: a stage change was written to the audit log'; end if;

  -- ----- 3. Chan cannot see or change Bina's interview while either is unfinished -----
  perform set_config('request.jwt.claims', '{"email":"t-chan@example.test"}', true);
  set local role authenticated;
  select count(*) into n from interviews where id = iv_b; if n <> 0 then raise exception 'FAIL 3a: Chan sees Bina''s unfinished scores'; end if;
  update interviews set ratings = '{"A1":1}' where id = iv_b;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 3b: Chan changed Bina''s scores'; end if;
  insert into interviews (candidate_id, interviewer_email, interviewer_name) values (cand, 't-chan@example.test', 'T Chan') returning id into iv_c;
  reset role;

  -- ----- 4. fair panel: Bina finished, but Chan sees her scores only after finishing his own -----
  perform set_config('request.jwt.claims', '{"email":"t-bina@example.test"}', true);
  set local role authenticated;
  update interviews set status = 'done', total = 80 where id = iv_b;
  reset role;
  perform set_config('request.jwt.claims', '{"email":"t-chan@example.test"}', true);
  set local role authenticated;
  select count(*) into n from interviews where id = iv_b; if n <> 0 then raise exception 'FAIL 4a: Chan sees Bina''s scores before finishing his own'; end if;
  update interviews set status = 'done', total = 70 where id = iv_c;
  select count(*) into n from interviews where id = iv_b; if n <> 1 then raise exception 'FAIL 4b: Chan cannot see Bina''s scores after finishing'; end if;
  update interviews set total = 10 where id = iv_b;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 4c: Chan changed Bina''s finished scores'; end if;
  reset role;

  -- ----- 5. interviewers cannot delete, edit templates, see the audit log or manage the team -----
  perform set_config('request.jwt.claims', '{"email":"t-bina@example.test"}', true);
  set local role authenticated;
  delete from candidates where id = cand; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 5a: interviewer deleted a candidate'; end if;
  delete from interviews where id = iv_b; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 5b: interviewer deleted an interview'; end if;
  delete from rounds where id = rnd; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 5c: interviewer deleted a round'; end if;
  begin insert into templates (name, content) values ('x', '{}'); raise exception 'FAIL 5d: interviewer created a template';
  exception when insufficient_privilege then null; end;
  update templates set name = 'hacked' where id = tpl; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 5e: interviewer edited a template'; end if;
  select count(*) into n from audit_log; if n <> 0 then raise exception 'FAIL 5f: interviewer reads the audit log'; end if;
  begin insert into allowed_users (email, display_name) values ('x@example.test', 'x'); raise exception 'FAIL 5g: interviewer added a team member';
  exception when insufficient_privilege then null; end;
  update allowed_users set is_admin = true where email = 't-bina@example.test'; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 5h: interviewer made herself admin'; end if;
  -- interviewers may add and edit candidates and create rounds
  update candidates set name = 'T Candidate B' where id = cand; get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL 5i: interviewer cannot edit a candidate'; end if;
  reset role;

  -- ----- 6. admin sees everything but cannot change someone else's scores -----
  perform set_config('request.jwt.claims', '{"email":"t-admin@example.test"}', true);
  set local role authenticated;
  select count(*) into n from interviews where candidate_id = cand; if n <> 2 then raise exception 'FAIL 6a: admin does not see all interviews (%)', n; end if;
  update interviews set total = 99 where id = iv_b; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 6b: admin changed another person''s scores'; end if;
  select count(*) into n from audit_log where round_id = rnd; if n = 0 then raise exception 'FAIL 6c: admin sees no audit rows for the round'; end if;
  -- the rating change by Bina is in the log, from nothing to 4
  select count(*) into n from audit_log where table_name = 'interviews' and row_id = iv_b::text and details -> 'ratings' -> 'to' ->> 'A1' = '4';
  if n <> 1 then raise exception 'FAIL 6d: rating change not in the audit log'; end if;
  -- Chan's attempted change to Bina's scores never happened, so it is not in the log
  select count(*) into n from audit_log where row_id = iv_b::text and actor = 't-chan@example.test';
  if n <> 0 then raise exception 'FAIL 6e: blocked change appears in the audit log'; end if;
  -- nobody can edit or delete the audit log
  begin update audit_log set actor = 'x'; raise exception 'FAIL 6f: admin edited the audit log';
  exception when insufficient_privilege then null; end;
  begin delete from audit_log; raise exception 'FAIL 6g: admin deleted the audit log';
  exception when insufficient_privilege then null; end;
  -- admin cannot remove themselves or drop their own admin tick
  delete from allowed_users where email = 't-admin@example.test'; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 6h: admin removed themselves'; end if;
  update allowed_users set is_admin = false where email = 't-admin@example.test'; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 6i: admin dropped their own admin tick'; end if;
  -- admin can change someone else's role
  update allowed_users set is_admin = true where email = 't-chan@example.test'; get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL 6j: admin cannot change a role'; end if;
  -- the ready-made template cannot be deleted
  delete from templates where id = builtin; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 6k: ready-made template deleted'; end if;
  -- a template used by a round can be deleted; the round keeps its frozen copy
  delete from templates where id = tpl; get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL 6l: used template cannot be deleted'; end if;
  select count(*) into n from rounds where id = rnd and template_id is null and template_snapshot is not null;
  if n <> 1 then raise exception 'FAIL 6m: round lost its template copy'; end if;
  -- admin can delete a candidate (and its interviews go with it)
  delete from candidates where id = cand; get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL 6n: admin cannot delete a candidate'; end if;
  reset role;

  -- ----- 7. an admin who is not an interviewer cannot start interviews -----
  perform set_config('request.jwt.claims', '{"email":"t-viewer@example.test"}', true);
  set local role authenticated;
  insert into candidates (round_id, name) values (rnd, 'T Two') returning id into cand;
  begin insert into interviews (candidate_id, interviewer_email, interviewer_name) values (cand, 't-viewer@example.test', 'T Viewer');
    raise exception 'FAIL 7a: non-interviewer started an interview';
  exception when insufficient_privilege then null; end;
  reset role;

  -- ----- 8. only one ready-made template can exist -----
  begin insert into templates (name, content, source) values ('dup', '{}', 'builtin'); raise exception 'FAIL 8a: second ready-made template allowed';
  exception when unique_violation then null; end;

  raise exception 'ALL RULE TESTS PASSED (test data rolled back)';
end $$;
