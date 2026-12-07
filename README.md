<div align="center">

<img src="docs/assets/hero.svg" alt="Interview Cockpit – a 60-minute interview with a stage clock, rubric and live score" width="100%"/>

<br/>

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-149eca?style=for-the-badge&logo=react&logoColor=white)](https://react.dev)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3fcf8e?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-38bdf8?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Gemini](https://img.shields.io/badge/Gemini-optional-8e75b2?style=for-the-badge&logo=googlegemini&logoColor=white)](https://aistudio.google.com)

<a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsathwikpl69%2Finterview-cockpit&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,GEMINI_API_KEY&envDescription=Supabase%20URL%20and%20anon%20key%2C%20plus%20an%20optional%20Gemini%20key&envLink=https%3A%2F%2Fgithub.com%2Fsathwikpl69%2Finterview-cockpit%23-step-4--the-keys&project-name=interview-cockpit&repository-name=interview-cockpit"><img src="https://vercel.com/button" alt="Deploy with Vercel"/></a>

**Stop running interviews from a spreadsheet and a stopwatch.**<br/>
One screen holds the clock, the questions, the model answers, the rubric and the live score.<br/>
When the panel is done, it tells you who goes through.

[Features](#-what-you-get) · [How it works](#-how-an-interview-flows) · [Set up](#-set-up-in-10-minutes) · [Deploy](#-deploy-to-vercel) · [Privacy](#-privacy-by-design) · [Tests](#-tests)

</div>

---

## ✨ What you get

<table>
<tr>
<td width="50%" valign="top">

### ⏱️ A clock for every stage
Five stages, each with its own timer. It beeps when time is up but **never moves on without you**. Unused minutes carry over.

</td>
<td width="50%" valign="top">

### 🎲 Questions nobody can pass on
Every candidate gets their **own questions and coding problem** from bigger pools, so people waiting in the queue can't share answers. Two panel members always see the same set.

</td>
</tr>
<tr>
<td valign="top">

### 🧭 Model answers, one click away
Each question shows what to listen for, other ways a good answer can sound, and what a weak answer sounds like. Coding problems come with hints in order and solutions in **JavaScript and Python**.

</td>
<td valign="top">

### ⭐ A 1–5 rubric with a pass rule
Weighted skills, a description of what 1, 3 and 5 look like, minimum scores per skill, and a clear **Strong yes / Hold / No**. The total updates as you score.

</td>
</tr>
<tr>
<td valign="top">

### 👥 Built for a panel
Interviewers see each other's scores **only after finishing their own**, so nobody is influenced. Big disagreements are flagged as *Needs discussion*.

</td>
<td valign="top">

### 📊 Live overview and Excel mark sheet
Admins watch who is being interviewed and which stage they're in, live. At the end, download an **Excel mark sheet** with panel scores, averages and rank.

</td>
</tr>
<tr>
<td valign="top">

### 🤖 Templates, with or without AI
Type a role and **Gemini drafts a whole template**: stages, questions, tasks and rubric. A person must review it and tick *checked* before it can be used. No AI? Duplicate a template and edit it by hand.

</td>
<td valign="top">

### 🌗 Light, dark or same as your device
A theme switch with no white flash on load. Every colour is paired for readable contrast in both themes.

</td>
</tr>
</table>

## 🎬 How an interview flows

<p align="center"><img src="docs/assets/stages.svg" alt="The five stages: Intro 12 minutes, Fundamentals 10, Live coding 13, Build with AI tools 20, Closing 5" width="100%"/></p>

```mermaid
flowchart LR
    A([📥 Import HR's Excel list]) --> B[🗂️ Create a round<br/>from a template]
    B --> C[👤 Assign interviewers]
    C --> D{{⏱️ Interview<br/>5 stages · 60 min}}
    D -->|"Download for candidate (.md)"| E[🧑‍💻 Candidate solves<br/>the task]
    E --> D
    D --> F[⭐ Score 1–5<br/>per skill]
    F --> G{Panel agrees?}
    G -->|yes| H([✅ Proceed / ❌ Not proceeding])
    G -->|"gap of 2+"| I([💬 Needs discussion])
    H --> J[(📊 Excel mark sheet)]
    I --> J
```

<details>
<summary><b>🏗️ How the pieces fit together</b></summary>
<br/>

```mermaid
flowchart TB
    subgraph Browser["🖥️ Browser (Next.js · React 19)"]
      UI[Pages: Overview · Rounds · Interview · Templates · Team · Audit]
    end
    subgraph Vercel["▲ Vercel"]
      API["/api/generate<br/>(server only)"]
    end
    subgraph Supabase["🟢 Supabase"]
      AUTH[Email link, then password]
      DB[(Postgres<br/>+ row level security<br/>+ audit log)]
      RT[Realtime]
    end
    G[✨ Google Gemini]
    UI -- sign in --> AUTH
    UI -- read / write, checked by RLS --> DB
    RT -- live updates --> UI
    UI -- "create template with AI" --> API --> G
```

- **Row level security** in [`supabase/schema.sql`](supabase/schema.sql) decides who may read or change each row: only people on the team can sign in, interviewers change only their own scores, admins manage rounds.
- Every insert, update and delete is written to an **audit log** that nobody can edit.
- The **Gemini key never reaches the browser**. Only the server route uses it.

</details>

---

## 🚀 Set up in 10 minutes

> **You need:** Node.js 20+, a free [Supabase](https://supabase.com) account, and (optional) a free [Google AI Studio](https://aistudio.google.com) key for AI templates.

### 🧱 Step 1 · Get the code

```bash
git clone https://github.com/sathwikpl69/interview-cockpit.git
cd interview-cockpit
npm install
```

### 🟢 Step 2 · Create the database

1. Go to [supabase.com](https://supabase.com) → **New project**. Pick any name and a strong database password.
2. Open **SQL Editor** → **New query**.
3. Open [`supabase/schema.sql`](supabase/schema.sql), and at the very bottom change `you@example.com` and `Your Name` to **your own email and name**. You will be the first admin.
4. Paste the whole file into the editor and press **Run**. It creates the tables, the security rules, the audit log and the realtime feed.

### ✉️ Step 3 · Turn on sign-in

People sign in with email and password. The first time (from **Send invite**) and after a forgotten password they get an email with a one-click button (and a code as backup), then set a password. They stay signed in on that device until they sign out.

1. **Authentication → Sign In / Providers → Email**: keep **Email** enabled.
2. **Authentication → URL Configuration → Redirect URLs**: add your site, e.g. `https://your-app.vercel.app/**` and `http://localhost:3000/**`.
3. **Authentication → Emails**: set both templates. The button opens the app, and one click on **Continue** signs in (the click stops company mail scanners from using the link up).

   **Confirm signup** (a first sign-in, so an invite). Subject: `You've been invited to Interview Cockpit`

   ```html
   <h2>You've been invited to Interview Cockpit</h2>
   <p>You have been added to the interview team. Press the button to sign in, then set a password for next time.</p>
   <p><a href="{{ .RedirectTo }}?invite={{ .Email }}&token_hash={{ .TokenHash }}&type=email" style="background:#0f766e;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block">Accept invite</a></p>
   <p>Or type this code on the sign-in page: <b>{{ .Token }}</b></p>
   <p style="color:#666;font-size:13px">The button and code work once and expire in an hour.</p>
   ```

   **Magic link** (later email sign-ins, e.g. a forgotten password). Subject: `Sign in to Interview Cockpit`

   ```html
   <h2>Sign in to Interview Cockpit</h2>
   <p>Press the button to sign in. You can then set a new password.</p>
   <p><a href="{{ .RedirectTo }}?invite={{ .Email }}&token_hash={{ .TokenHash }}&type=email" style="background:#0f766e;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block">Sign in</a></p>
   <p>Or type this code on the sign-in page: <b>{{ .Token }}</b></p>
   <p style="color:#666;font-size:13px">The button and code work once and expire in an hour. If you did not ask for this, ignore it.</p>
   ```

> [!TIP]
> Supabase's built-in email is fine for trying it out, but it only sends a few emails per hour. For a real hiring day, add your own SMTP under **Authentication → Emails → SMTP settings**.

### 🔑 Step 4 · The keys

Copy the example file:

```bash
cp .env.example .env.local
```

Then fill in `.env.local`:

| Variable | Where to find it | Needed? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → **Project Settings → API** (or the **Connect** button) → *Project URL* | ✅ Yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same page → the **anon / publishable** key | ✅ Yes |
| `GEMINI_API_KEY` | [aistudio.google.com/api-keys](https://aistudio.google.com/api-keys) → **Create API key** | Only for *Create a template with AI* |
| `GEMINI_MODEL` | Leave out to use `gemini-flash-latest` | Optional |

```env
NEXT_PUBLIC_SUPABASE_URL=https://abcd1234.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...your-anon-key
GEMINI_API_KEY=AIza...your-gemini-key
```

> [!CAUTION]
> Use only the **anon / publishable** key. It is safe in the browser because row level security protects the data. **Never** put the `service_role` / secret key in this app, in `.env.local`, or in Vercel. `.env.local` is already in `.gitignore`, so keys are never committed.

### ▶️ Step 5 · Run it

```bash
npm run dev
```

Open **http://localhost:3000**, type the email you put in `schema.sql`, enter the code from your inbox, and you're in. 🎉
Add the rest of your panel from the **Team** page.

---

## ▲ Deploy to Vercel

**One click:** press the button at the top, or follow the steps:

1. Push your copy to GitHub, then on [vercel.com](https://vercel.com) → **Add New… → Project** → import the repo.
2. Under **Environment Variables**, add the same keys as in `.env.local`:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and, if you want AI templates, `GEMINI_API_KEY`.
3. Press **Deploy**. In about a minute you get an address like `https://interview-cockpit.vercel.app`.
4. Back in Supabase → **Authentication → URL Configuration**, set **Site URL** to that Vercel address and add it under **Redirect URLs**.

> [!NOTE]
> A free Supabase project pauses after a week without use. Your data is kept: open the Supabase dashboard and press **Restore** before the next hiring round.

---

## 🧩 Templates: bring your own questions

This repository ships with **`Sample – Tech Intern (demo)`**, a template with **made-up questions** so you can see how everything works. It is **not** a real question bank.

To run real interviews, make your own:

- **Templates → Duplicate** the sample and edit the copy by hand, or
- **Templates → Create a template with AI**: describe the role and review what Gemini drafts, or
- edit [`src/lib/templates/tech-intern.json`](src/lib/templates/tech-intern.json). The ready-made template follows this file.

> [!IMPORTANT]
> Keep your real questions, model answers and solutions **out of a public repository**. Candidates can find them. Templates you create in the app live in **your** Supabase database, not in the code.

<details>
<summary><b>📐 What a template contains</b></summary>
<br/>

| Part | What it is |
|---|---|
| **Stages** | Name, minutes, which skills it scores, a short guide, and how many questions each candidate gets from the pool |
| **Skills (criteria)** | Name, group, weight (all weights add up to 100), and what a 1, 3 and 5 look like |
| **Pass rule** | Minimum total, minimum per skill, minimum average for a group, and "no rating of 1" |
| **Questions** | Question + model answer (what to listen for, good and weak answers) |
| **Tasks** | Live coding (no AI) or build (AI tools allowed): brief, examples, sample data, hints, follow-ups, solutions |

Every template is checked against [`src/lib/template.ts`](src/lib/template.ts) on every save, AI draft and import, so a broken template can never reach an interview.

</details>

---

## 🔒 Privacy by design

- 📵 **Phone numbers, emails and addresses are never imported** from HR's Excel file, only what the interview needs.
- 📄 The candidate's task file **never contains solutions, hints or look-for notes**. A test checks this.
- 🧊 A round keeps a **frozen copy** of its template, so editing a template later never changes past scores.
- 🛡️ **Row level security** on every table, plus an **audit log** nobody can edit.
- 🔑 The **AI key stays on the server**. The browser only ever has the public anon key.

---

## 🧪 Tests

```bash
npm test                  # scoring, pass rule, question picks, Excel import/export, candidate files, theme, sign-in
GEMINI_LIVE=1 npm test    # also makes one real Gemini call (needs GEMINI_API_KEY)
npm run lint              # ESLint
```

Every sample coding solution is actually **run** against the examples the candidate sees, in both JavaScript and Python.

## 🛠️ Built with

**Next.js 16** (App Router) · **React 19** · **TypeScript** · **Tailwind CSS v4** · **shadcn/ui** (Base UI) · **Supabase** (Postgres, Auth, Realtime, RLS) · **Zod** · **ExcelJS** · **Google Gemini** · **Vitest**

<div align="center">

<br/>

**Made for interviewers who want every candidate judged the same way.** ⏱️

If it helps your hiring, a ⭐ on the repo is very welcome.

</div>
