# Product Design Studio

A web app that walks product design and industrial design students through a project in seven phases. It is a companion to Design Challenge Studio and works the same way, with tools for visual and physical work.

**Status:** early prototype. Blank projects and the worked examples work without an account, saving in the browser. The design challenges need an account. Signing in also adds online projects and teams.

## Tools in each phase

| Phase | Tools | Bring to the review |
|---|---|---|
| Brief | Design brief, AEIOU, schedule | A one-page brief, AEIOU notes and a dated schedule |
| Research | User observations, product map, brand emulation, body and hand sizes | Photos, a product map, three brand studies and a size sheet |
| Define | Insights, weighted design criteria, mood board (built from notes or uploaded) | Insights, a specification and a mood board |
| Ideate | Sketch wall with voting, idea mixer (morphological chart) | A wall of sketches and three or more concepts |
| Develop | Concept scoring, models, user tests, critique notes, going back | A chosen concept, proven by models and tests |
| Detail | Color, material and finish (CMF), parts list, manufacturing check | Final CAD, a CMF sheet and a costed parts list |
| Present | Presentation plan, handoff checklist | Boards, a final model and clean files |

Each phase also lists common tools, from markers and foam to Alias, Rhino, SolidWorks, Blender and KeyShot. The Toolbox page shows them all. The Case study page turns the entries into a portfolio draft. Its "Copy for AI" button copies the draft with instructions for writing a final report in any AI tool. The app itself does not use AI. The instructions are `AIASK` in `content.js`.

Pictures can be uploaded, taken with a phone or pasted. They are shrunk, then kept in the browser or, for online projects, in private storage. Backups and Word downloads include them.

Three demonstration projects are included: a light, a peeler and a watering can. Their people, numbers and quotes are made up. They are for learning the process, not designs to build. Their Brand emulation pages discuss real brands, which are not connected with this app. The images on those pages are made-up samples, drawn by the app without any logos. Six design challenges (a stool, a repair kit, a hair dryer, a desk organizer, a chair and a compact camera) come with the brief filled in, starting AEIOU notes for students to check, and three example observations. The observations are made up and labelled that way. They are shown on the page but never saved in a project, so they do not count as research or appear in the case study.

## Run it

Put the files on any web server, or open `index.html` in a browser. There is nothing to install or build.

## Files

- `index.html`: the page
- `style.css`: how it looks
- `content.js`: phases, instructions, checklists, demonstration projects, design challenges, software list, references and the worked examples. Edit this file to change what is taught.
- `app.js`: drawing, saving, pictures, Word files and the account screens
- `cloud.js`: accounts, teams and syncing
- `config.js`: which Supabase project to use
- `supabase/schema.sql`: the database tables and access rules
- `supabase/002_usage_and_details.sql`: counts for the Usage section on the Site admin page, and optional details in each account
- `supabase/003_storage.sql`: sizes for the Storage section on the Site admin page
- `supabase/004_delete.sql`: lets the developer delete accounts, teams and projects on the Site admin page
- `tests/`: automatic tests

## Accounts and teams

- Online projects open on any computer. They can be personal or shared with a team.
- Changes, votes and comments appear for teammates straight away.
- Instructors create a class, read their teams' work, see progress and comment. They cannot change the work.
- Accounts, teams and classes are separate from Design Challenge Studio. People sign up for each app.

See `SETUP.md` to set this up.
