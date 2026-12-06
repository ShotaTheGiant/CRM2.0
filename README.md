# Tap My Menu CRM

A sales CRM for two partners, built as a single HTML file on Firebase (Auth + Firestore).

- **Files:** `index.html` (page), `style.css` (styles), `app.js` (app logic)
- **Firebase project:** `crm-software-e3bb5`
- **Security rules:** `firestore.rules`

---

## Features

### Login
- Email + password sign-in only. There is no public sign-up page.
- "Keep me signed in" option and a "Forgot password?" reset link.
- Only team members can read or change data. The owner email is set in `firestore.rules`, and everyone else is managed in **Settings → Team**.

### Dashboard (analytics)
- Range switch: 7 days / 30 days / 90 days / All time.
- KPI tiles:
  - Calls made
  - Connect rate
  - Demos booked
  - Call → demo %
  - Deals won
  - Demo win rate
  - New monthly revenue (plus one-time revenue)
  - Total monthly revenue
  - Open leads
- Comparison with the previous period (▲ / ▼ %).
- Charts:
  - Calls per day, split by person
  - Call outcomes
  - Pipeline by stage
  - Revenue won over the last 6 months
- Team leaderboard: calls, conversations, demos, wins and monthly revenue for each partner.
- "Today" panel: upcoming demos, callbacks due today, and your tasks that are due.
- Recent activity feed with a **Clear** button. It only clears your own view (calls and stats are kept); *Show all* brings it back.
- **Reset calls…** (Calls per day card, or Settings): delete logged calls for **one member or everyone**, for today, yesterday, a chosen day, a date range or all time. You can also put those leads back in the calling queue as *New*. Owners can reset anyone; members can only reset their own calls.

### Cold calling
- Shows one lead at a time with a large **Call** button (opens the phone dialer), a **Copy** button, a Google Maps link, the lead's details and its call history.
- Queue filters:
  - Due now (new leads + callbacks)
  - New only
  - Callbacks due
  - All open leads
  - By list, city, area and assigned person
  - **Call order:** list order, most reviews first (busiest places), highest rating first, or fewest reviews first
- A red **Closed today** badge shows when the place is closed today, according to its *Closed on* days.
- Outcome buttons, with keyboard shortcuts:

| Key | Outcome | What happens |
|---|---|---|
| 1 | No answer | Moves to *No answer / Call back*; returns to the queue in about 3 h (next day at 11:00 if that would be late in the evening) |
| 2 | Call back later | You pick a date and time; it returns to the queue then |
| 3 | Interested | Moves to *Called*; optional follow-up date |
| 4 | Demo booked | Moves to *Demo booked*, saves the demo date and creates a high-priority demo task |
| 5 | Not interested | Moves to *Lost*, with a reason |
| 6 | Wrong number | Moves to *Lost* |
| S | Skip | Shows the next lead (for this session only) |

- Call notes are saved with each outcome.
- **No double calling:** while one partner has a lead open, it is hidden from the other partner for 10 minutes.
- Shared call script, editable from the calling page or from Settings.
- Session counter: calls and demos booked.

### Excel / CSV import
- Accepts `.xlsx`, `.xls` and `.csv`. If the file has several sheets, you pick one.
- Matches columns automatically, including Bulgarian headers (Заведение, Телефон, Град, Адрес, Собственик…). You can change any match by hand.
- Skips duplicates: the same place name with the same phone, area or city. Branches of a chain, like *Franco Di Roma (Mladost 4)*, have different names, so they're kept.
- Understands place lists with columns like *Name, Cuisine, Area, Address, Rating, Reviews, Price, Phone, Closed on*. These become real fields you can filter and sort by, and a `#` column is ignored.
- If the file has no city column, you set one city for all rows (it's guessed from the file name, e.g. `sofia_places_to_eat.csv` → Sofia).
- The type is guessed from the cuisine (Bakery / Café / Restaurant…).
- Any other columns are saved into the lead's notes.
- You name the list (the *source*) and can assign all imported leads to one person.

### Leads
- **Place details:** cuisine, area/district, Google rating, number of reviews, price level (€–€€€€) and closed days. These are shown on the calling screen, the board, the table and the lead panel.
- **Board view:** drag cards between stages.
- **Table view:** sort by any column, then show more rows as needed.
- Search across name, phone, city, address, email and list. Filter by stage, owner, list and city.
- Bulk actions in the table: assign, move to a stage, delete.
- Lead panel: edit every field, see the timeline, add notes, see linked tasks, add a task, mark as won, open the lead in calling, delete it.
- Marking a lead **Won** asks for the one-time tag price, the monthly subscription, the number of tables and who closed the deal.
- Export to CSV.
- **Deleting a lead** (one or in bulk) also deletes its calls and notes, so it disappears from all analytics. Linked tasks can be deleted too, and clients/payments are kept.
- **Delete a single call or note** with the × next to it in the lead's history (lead panel or calling screen). The lead's call counter updates.

**Pipeline stages:** New → No answer / Call back → Called → Demo booked → Demo done → Proposal sent → Won / Lost

### Tasks
- **Board view:** To do / In progress / Done, with drag and drop.
- **List view:** grouped into Overdue, Today, Next 7 days, Later, No due date and Done recently.
- Quick-add bar: title, assignee, due date and priority.
- Each task can have a description, assignee, due date, priority (high / medium / low), status and linked lead.
- Filters: assignee (Everyone / My tasks / Unassigned / a person), due date, priority, search.
- The sidebar badge shows your overdue tasks and tasks due today.

### Payments (client subscriptions)
- One row per client: payment per month, method (Cash / Revolut / …), current paid period (from – to), status, install date, total paid and notes.
- **Statuses** are worked out automatically from the paid period:
  - **Paid:** the period ends more than 7 days from now
  - **Due in Xd:** the period ends within 7 days
  - **Overdue Xd:** the period has ended
  - **No payment yet:** no payment has been recorded
  - **Paused:** seasonal clients, left out of overdue counts and expected income
  - **Ended:** former clients
- **Record payment:** the next period starts where the last one ended (e.g. 13.11 → 13.12, then 13.12 → 13.01). The amount is pre-filled from the monthly price. You can pay several months at once, and pick the date received and the method.
- KPI tiles: expected per month, collected this month (vs last month), overdue/unpaid (with money at risk), due in 7 days, total collected, and the Cash / Revolut split.
- Chart of money collected per month by payment method, plus a list of recent payments.
- Client card: edit the details, see the full payment history, delete a wrong payment.
- **Import clients:** upload your payments tracker (.csv/.xlsx). Columns are matched automatically (*Name of the client, Payment per month, Payment date /From/, Payment date /To/, Payment method, Notes, Install Date*). Dates like `13.11.2026` are understood, and each row's from/to becomes that client's current paid period. Seasonal clients whose period has ended are imported as Paused.
- When a lead is marked **Won**, it is added to Payments automatically with its monthly price.
- The sidebar badge shows how many clients are overdue or haven't paid yet.

### Settings
- Change your display name and send yourself a password reset email.
- **Team management** (owners only): add members, make someone an owner, or **remove** a member. A removed member loses access immediately (they see a "no access" screen), and you choose who gets their open leads and tasks. Their past history stays.
- Edit the call script.
- Export all leads, tasks, the call log or payments to CSV.
- Sign out.

---

## Setup (one time, in the Firebase console)

1. **Authentication → Sign-in method:** enable **Email/Password**.
2. **Authentication → Users → Add user:** create one account for you and one for your partner.
3. **Authentication → Settings → User actions:** untick **Enable create (sign-up)**.
4. **Firestore Database → Create database.**
5. **Firestore Database → Rules:** paste in `firestore.rules`, replace `you@example.com` with **your** login email (lowercase), and click **Publish**.
6. Open the site (or `index.html` through a local server, see below) and sign in.

7. The first time you (the owner) open the CRM, the team list is created automatically: you as owner, plus anyone who has already logged in as a member.

Until step 5 is done, the app shows a "You don't have access" screen.

### Hosting on GitHub Pages
1. Push this repo to GitHub.
2. Repo **Settings → Pages → Source:** *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. Your CRM will be at `https://<your-username>.github.io/<repo-name>/`.
4. In Firebase: **Authentication → Settings → Authorized domains → Add domain** `<your-username>.github.io`.

> Opening `index.html` by double-clicking won't work, because browsers block `app.js` (a module) from `file://`. Use GitHub Pages or Firebase Hosting, or run `npx serve .` (or `python -m http.server`) in the folder and open the address it prints.

> The Firebase `apiKey` in `app.js` is meant to be public; that's normal for web apps. Your data is protected by Authentication and `firestore.rules`.

### Using it on phones (optional, Firebase Hosting instead of GitHub Pages)
Host the file so both partners can open it from any device:

```bash
npm install -g firebase-tools
firebase login
firebase init hosting      # choose project crm-software-e3bb5, public folder e.g. "public"
# copy index.html, style.css and app.js into public/
firebase deploy
```

Your CRM will then be at `https://crm-software-e3bb5.web.app`.

---

## On your phone
The CRM works on phones: there's a bottom menu, swipeable boards, lead and payment lists shown as cards, and pop-ups that slide up from the bottom. On the calling screen, the outcome buttons stay pinned above the menu.

**Install it like an app:** open the CRM link in your phone's browser.
- **iPhone (Safari):** Share → *Add to Home Screen*
- **Android (Chrome):** ⋮ menu → *Add to Home screen* / *Install app*

## Team members
**Add:** Settings → Team → **+ Add member** (email + role). Then create their login in Firebase console → Authentication → Users → Add user, with the same email.

**Remove:** Settings → Team → **Remove**. Access ends immediately, and their open leads and tasks go to whoever you choose. Deleting their login in Firebase → Authentication is optional.

**Changed email?** Log in with the new email, then **Remove** the old one and tick *"Same person with a new email"*. All calls, wins, notes, tasks and payments move to the new email, and the duplicate disappears.

**Roles:** *Member* has full access to leads, calling, tasks and payments. *Owner* can also manage the team. The email in `firestore.rules` is always an owner and can never be locked out.

---

## Data model (Firestore)

| Collection | Contents |
|---|---|
| `leads` | name, contact, phone, email, city, address, type, source, owner, stage, oneTime, monthly, tables, demoAt, nextCallAt, callCount, lastCallAt, lastOutcome, lostReason, wonAt, wonBy, notes, createdAt, createdBy, updatedAt, callingBy, callingAt |
| `tasks` | title, description, assignee, due (YYYY-MM-DD), priority, status (todo / doing / done), leadId, leadName, createdBy, createdAt, doneAt |
| `activities` | type (call / stage / note / created / import / task / payment), outcome, leadId, leadName, note, by, at |
| `clients` | name, monthly, method, status (active / paused / ended), installDate, phone, city, notes, leadId, createdAt |
| `payments` | clientId, clientName, amount, from, to (YYYY-MM-DD), date (received), method, note, by, createdAt |
| `members` | document id = email; role (owner / member), name, addedBy, addedAt. **This is the access list.** |
| `users` | email, name, lastSeen, removed |
| `settings/general` | script (the shared call script) |

All times are stored as milliseconds (`Date.now()`). Money is in **€**. To change the currency, edit `CURRENCY` at the top of `app.js`.

---

## Customising
These constants are at the top of `app.js`:

- `APP_NAME`: the name shown on the login page and in the sidebar
- `CURRENCY`: the currency symbol
- `STAGES`: pipeline stage names and colours
- `OUTCOMES`: call outcome labels
- `LEAD_TYPES`: lead types (Restaurant, Bar, Cafe, Hotel…)
- `LOST_REASONS`: reasons offered when a lead is marked lost
- `PAY_METHODS`: payment methods (Cash, Revolut, Bank transfer, Card, Other)
- `DEFAULT_SCRIPT`: the starting call script

## Libraries (loaded from CDN)
- Firebase JS SDK 10.12.2
- Chart.js 4.4.1
- SheetJS (xlsx) 0.18.5
