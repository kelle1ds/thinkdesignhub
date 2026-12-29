# Turning on accounts and teams

The app works without this. Until `config.js` is filled in, there are no logins and work stays in each browser. Menu names in Supabase can change slightly.

## 1. Create the database

1. Sign up at [supabase.com](https://supabase.com) and create a new project. Choose a region near your students. Keep the database password in a password manager; the app never needs it.
2. Open **SQL Editor**, start a new query, paste in all of [supabase/schema.sql](supabase/schema.sql) and click **Run**. Run it once, in a new project only. If anything fails, nothing is changed.
3. Do the same with [supabase/002_instructor.sql](supabase/002_instructor.sql), which adds classes and comments. 
4. Then do the same with [supabase/003_roles.sql](supabase/003_roles.sql), which adds the developer and instructor roles.
5. Then [supabase/004_personal.sql](supabase/004_personal.sql), which adds online projects for people working alone.
6. Then [supabase/005_images.sql](supabase/005_images.sql), which adds private storage for images on idea cards.
7. Then [supabase/006_challenge_info.sql](supabase/006_challenge_info.sql), which lets teams add information to their challenge.
8. Then [supabase/007_usage.sql](supabase/007_usage.sql), which adds the counts for the Usage section on the Site admin page.
9. Then [supabase/008_account_details.sql](supabase/008_account_details.sql), which adds optional details to each account.
10. Then [supabase/009_storage.sql](supabase/009_storage.sql), which measures how full the free plan is, for the Storage section on the Site admin page.
11. Then [supabase/010_delete.sql](supabase/010_delete.sql), which lets the developer delete accounts, teams and projects from the Site admin page.

If your database is already in use, run only the files you have not run before, in number order. They keep existing work. Run them **before** uploading the matching version of the app, because the new app cannot load teams without them.

## 2. Set up sign-in

1. Go to **Authentication > URL Configuration**. Set the **Site URL** to the app's address, for example `https://kelle1ds.github.io/design-thinking/`, and add the same address under **Redirect URLs**.
2. Choose how to handle email. Supabase's built-in email only reaches members of your own Supabase organization, at about two messages an hour, so it will not work for a class.
   - **Best: connect an email account** under **Authentication > Emails > SMTP Settings**. An email service or a mailbox from your web host works. Students then confirm their address and can reset forgotten passwords. Raise the email limit under **Rate Limits** if a whole class signs up at once.
   - **Quick trial: turn off "Confirm email"** under **Authentication > Sign In / Providers > Email**. Students can sign up at once, but nobody checks that an address is real, and forgotten passwords cannot be reset by email.
3. In the same Email settings, set the minimum password length to 8.

## 3. Connect the app

1. In **Project Settings**, copy the **Project URL** and the **publishable key** (it starts with `sb_publishable_`).
2. Put both in `config.js`.

The publishable key is meant to be public. The access rules in the database protect the data. **Never** put a secret key (`sb_secret_...` or `service_role`) in `config.js` or anywhere else in this repository.

## 4. Check it before students use it

1. Open the site in two different browsers and create two accounts.
2. Create a team in one, and join it from the other with the code.
3. Open the same project in both. A card added in one should appear in the other within a second or two.
4. Sign in with a third account that is not on the team. It should see none of the team's work.

## Choosing the developer

The developer approves instructors. There is one, and only someone with access to the Supabase project can choose who it is.

1. Create an account on the site, open the link in the confirmation email, and sign in.
2. In Supabase's **SQL Editor**, run this with your own address: `select private.make_developer('you@example.com');`
3. Reload the site. **Site admin** is now in your account window.

Running it again with another address moves the role to that person. Do not save your address in this repository.

## Using it with a class

1. The instructor signs in, opens the project menu, opens **Are you an instructor?** and asks for access. After the developer approves the request in **Site admin**, the same place lets them create a class.
2. The class page shows a class code. **Copy instructions for teams** gives you text to send to students.
3. Each team's leader opens **Team settings** and enters the class code. A student working alone opens **Settings** beside **Your online projects** instead.
4. The class page then lists every team with its progress, last change and open comments. Open a project to read it and comment.

Comments are visible to the whole team. Anyone on the team, or the instructor, can mark a conversation as done. There are no email notices for new comments; open ones are counted in the app's menu.

## Good to know

- **Who counts as an instructor:** only people the developer approves. Names are whatever someone typed, so approve by email address. Removing an instructor pauses their classes: they can no longer read or comment, and teams keep their work. Even an approved instructor sees nothing until a team's leader enters the class code.

- **Pausing:** a free Supabase project is paused after about a week with little activity, such as over a break. Supabase emails the owner first, and you can restore it from the dashboard. Paid plans are not paused.
- **Backups:** do not count on automatic backups on the free plan. Ask teams to use **Download a backup** in the project menu at milestones.
- **Student data:** names, emails and project work are stored with Supabase. Check with your school's IT or privacy office (FERPA in the US) before using this in a course. Keep grades out of it.
- **Who can sign up:** anyone who finds the site can create an account, but can only see teams they have a join code for. You can turn off new sign-ups in Supabase once everyone has joined.
- **Deleting accounts, teams and projects:** the developer does this in **Site admin**. A deleted team or project is hidden and can be restored until it is deleted for good. Deleting an account is always for good: teams keep the person's cards without their name, their own online projects go, and any team they led passes to whoever has been on it longest. Use Site admin rather than Supabase's **Authentication > Users**, which leaves images behind and can leave a team without a leader.
- **Images:** up to three on each idea, 100 in a project and 3000 on the whole site, so they fit in the free plan's 1 GB of storage. The app shrinks each one to about 200 KB. An image someone removes is deleted for good the next time the project is opened after a day with no changes to its ideas. Backups do not include images.

## Tests

From this folder, run `python -m http.server 8942`, then open:

- `http://127.0.0.1:8942/tests/rules.html`: tries to break the access rules
- `http://127.0.0.1:8942/tests/app.html`: two students and an instructor working on one project

Both run in the browser against a temporary Postgres database and need an internet connection to load it. They do not touch your Supabase project.
