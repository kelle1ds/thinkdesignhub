# Setting up accounts and teams

Without this, blank projects and the worked examples still work, saved only in the browser. The design challenges need an account.

Product Design Studio has its own Supabase project, separate from Design Challenge Studio's. People sign up for each app.

Do the steps in this order.

1. **Create a project** at [supabase.com](https://supabase.com). Choose a region near your students. Keep the database password in a password manager. The app never needs it.
2. **Add the tables.** Open SQL Editor, start a new query, paste all of `supabase/schema.sql` and run it once. Then do the same with `supabase/002_usage_and_details.sql`, `supabase/003_storage.sql` and `supabase/004_delete.sql`, in that order. If any part of a file fails, that file changes nothing.
3. **Set the web address.** Under Authentication, URL Configuration, enter this site's address as the Site URL and under Redirect URLs.
4. **Connect an email account** under Authentication, Emails, SMTP Settings. Supabase's own email only reaches members of your Supabase organization. Set the minimum password length to 8.
5. **Fill in `config.js`** with the project's web address and its *publishable* key, which is meant to be public. Never put a secret key in it.
6. **Upload the app files.**
7. **Choose the developer.** Create an account on the site and confirm the email. Then run `select private.make_developer('you@example.com');` in the SQL Editor with your own address. Do not save the address in this repository.

## Who can see what

| Person | Can do |
|---|---|
| Team member | Read and change everything in the team's projects |
| Instructor | Read and comment on projects of teams in their class |
| Developer | See lists of accounts, classes and teams, and the names of projects, and delete them. Cannot open projects unless they are also on the team or teach the class |
| Anyone else | Nothing |

Entering a class code gives the instructor access to all of that team's projects. Leaving the class ends it.

## Limits

- 100 pictures in a project, each at most 300 KB
- 3000 pictures in all. This keeps them inside the 1 GB of storage in Supabase's free plan.
- 50 projects in a team, 3000 cards and 2000 comments in a project

The Site admin page has a Storage section that shows how full the free plan is. From 75%, a yellow strip warns the developer at the top of every page. The 1 GB for files is shared by every project in the same Supabase organization, so this app counts itself as full at 500 MB.

## Deleting accounts, teams and projects

The developer does this on the Site admin page. It shows the names of projects and how many cards they have, but not what is in them.

- **Teams and projects** go in two steps. Delete hides one from everyone on the team, and it can be restored. "Delete for good" then removes it with its comments and pictures.
- **Accounts** are deleted at once and cannot be restored. To confirm, type the person's email address. Their own online projects and any classes they teach go too. Teams keep the cards they added, without their name. If they led a team, whoever has been on it longest takes over.
- The developer's own account cannot be deleted there.

Pictures are cleared as part of each step. If that is interrupted, the Storage section shows what is left, with a button to delete it. Do not delete rows from `storage.objects` with SQL, because the files would stay.

## Tests

Start a web server in this folder and open these pages. They run on a temporary database in the browser and never touch the real one. They need an internet connection.

- `tests/rules.html`: who can read and change what
- `tests/app.html`: several people using the app at the same time
