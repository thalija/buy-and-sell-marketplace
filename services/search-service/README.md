# Marketplace search service

Finds items for sale by category.

**Written by a teammate on the course project.** Ahmed Thalij integrated it into this project. The code in `src/` is the teammate's work, unchanged.

Changes made during integration:

- Added a `Dockerfile` and `.env.example`
- Removed the scripts that started a separate test database, because the project's `docker-compose.yml` now does that
- Updated packages that had security alerts
- Took the course code out of the package name
- Rewrote this README

## API

`GET /search?category=Music`

Returns a list of items with `itemId`, `userId`, `itemName`, `category`, `price`, `location`, `status` and `description`. Without a category it returns status 400.

It reads from the `Buy` view, which is defined in `db/schema.sql`.

## Run it

It starts with the rest of the project: run `docker compose up --build` in the main folder.

To run it alone, start the database first, then:

```bash
cp .env.example .env
npm install
npm run dev
```
