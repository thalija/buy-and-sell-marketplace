# Buy and Sell Marketplace

A course project: users log in and manage items they want to sell.
Express 5, Handlebars, MariaDB. Routes are in `app.js`, pages in `views/`, database files in `db/`.

## Commands

- First time: `cp .env.example .env`, then `echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env`
- Run everything: `docker compose up --build`, then open http://localhost:3000
- Run only the main app outside Docker: `docker compose up -d --build --wait db search`, `npm install`, `npm start`
- Tests: `npm test`. They need the `db` and `search` containers, and remove what they add.
- After changing `db/schema.sql` or `db/seed.sql`: `docker compose down -v`, then start again
- Demo logins are in the README.

## Search service

`services/search-service/` was written by a teammate. Keep the credit in both READMEs.
Do not change `src/` there without asking. Make changes in the main app or the `Buy` view instead.

## Code

- CommonJS and plain Express. Ask before adding a package.
- Use `?` placeholders for every SQL value.
- Get the user ID from the session, never from the request. Every item query that changes data also filters by `userId`.
- Use `db.query()`, which returns its connection even when a query fails.
- Protect pages with `requireLogin`. Check item fields with `validateItem.js`.
- Let route errors reach the error handler in `app.js`. It logs the details and shows users a plain message.
- Pages hold only their own content. `views/layouts/main.hbs` adds the page shell and menu. Pass a `title` to `res.render`.
- Escape output with `{{ }}`. Use `{{{ }}}` only for the layout body.

## Workflow

- The code branch is `master`. Never commit or push to it.
- Use a `feature/`, `fix/` or `docs/` branch and one small pull request per change.
- Update the README and this file when commands or folders change.

## Security

This repository is public. Never commit `.env`, passwords or the school database address.
Use a local database only.
