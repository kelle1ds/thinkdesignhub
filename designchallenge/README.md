# Design Challenge Studio

A web app that walks a design team through six phases: empathize, define, ideate, prototype, test and implement. It is aimed at engineering senior design students, and can also be used in other courses and in industry.

**Status:** early prototype.

## Tools in each phase

| Phase | Tools |
|---|---|
| Empathize | Interview notes, empathy map |
| Define | Needs, measurable requirements, needs to requirements table |
| Ideate | Idea wall with voting, weighted Pugh matrix |
| Prototype | Prototype plan, build log |
| Test | Test results, feedback grid, log of going back a phase |
| Implement | Action plan, risk scoring (short FMEA) |

The Trace page links each user quote to a need, a requirement and a test result. The Report page turns a team's entries into a draft report. Each phase page downloads as a Word document, built in the browser.

## Run it

Open `index.html` in a browser. There is nothing to install or build. The fonts load from Google Fonts; without a connection, the app uses system fonts.

## Where work is saved

By default, work is saved only in the browser it was entered in. Use the project menu to back up a project or open a backup on another computer.

With accounts turned on, people can keep their own projects online and open them on any computer by signing in. They can also join a team with a code and edit shared projects together. Changes appear on teammates' screens as they are made, and if two people change the same card, the app asks which version to keep. This needs a free or paid [Supabase](https://supabase.com) project. See [SETUP.md](SETUP.md).

An instructor can create a class. Teams that enter its code let the instructor read their work, follow their progress on one page and comment on any card, phase or project. Instructors cannot change a team's work, and a team can leave the class at any time.

### Roles

| Role | Who | What they can do |
|---|---|---|
| Developer | One person, set in the database | Approve or remove instructors; see lists of accounts, classes and teams; delete accounts, teams and projects. Sees the names of projects, but cannot open them |
| Instructor | Approved by the developer | Create classes, read their teams' work, comment |
| Team leader | Whoever creates the team, until they hand it over | Manage members and codes, join a class |
| Member | Anyone who joins with the team's code | Edit the team's projects, comment |

Four design challenges are included: medication reminders, food pantry sorting, moving loads up stairs and a lunch box. Only the challenge and the Empathize page are filled in, with made-up interviews. Teams complete the rest. Anyone can read the overviews; starting one needs an account.

Three demonstration projects are included as worked examples: a jar opener, a desk lamp (industrial design) and a scissor jack (mechanical engineering). Their people, quotes and test results are made up. They are for learning the process, not designs to build.

## iPhone and iPad

Open the site in Safari, tap Share, then Add to Home Screen, to use it like an app. A Home Screen app keeps its own storage, so projects saved only in Safari do not appear in it. Team projects appear after signing in.

## References

Each phase in the app lists the sources for its methods. The list is `CITE` and `REFS` in `index.html`.

## Files

- `index.html`: the app
- `config.js`: the address of the database, empty by default
- `cloud.js`: accounts, teams and syncing
- `supabase/schema.sql`: database tables and access rules
- `supabase/002_instructor.sql`: adds classes, the instructor view and comments
- `supabase/003_roles.sql`: adds the developer and approved instructors
- `supabase/004_personal.sql`: adds online projects for people working alone
- `supabase/005_images.sql`: adds private storage for images on idea cards
- `supabase/006_challenge_info.sql`: lets teams add information to their challenge
- `supabase/007_usage.sql`: counts for the Usage section on the Site admin page
- `supabase/008_account_details.sql`: optional details in each account
- `supabase/009_storage.sql`: sizes for the Storage section on the Site admin page
- `supabase/010_delete.sql`: lets the developer delete accounts, teams and projects
- `tests/`: browser tests

## Planned next

- Photos in the build log
- Custom templates for other courses and industry
