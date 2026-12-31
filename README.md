# Buy and Sell Marketplace

A web app where people list things they want to sell and browse what others are selling. I built it for a software engineering course at Oregon State University.

Built with Node.js, Express, Handlebars and MariaDB. The search service uses TypeScript.

## Run it

You need Docker.

```bash
git clone https://github.com/thalija/buy-and-sell-marketplace.git
cd buy-and-sell-marketplace
cp .env.example .env
docker compose up --build
```

Open http://localhost:3000 and log in with a demo account:

| Username | Password |
|---|---|
| `demo_seller` | `demo-password` |
| `demo_buyer` | `demo-password` |

To delete the database and start again, run `docker compose down -v`.

## What works

- [x] Log in and log out
- [x] Add, edit and delete your own items
- [x] Browse other people's items by category
- [ ] Register a new account
- [ ] Wishlist
- [ ] Help page

## How it fits together

| Part | Folder | Built by |
|---|---|---|
| Main app | this folder | Ahmed Thalij |
| Search service | `services/search-service/` | A teammate |
| Database | `db/` | Ahmed Thalij |

When someone searches on the Buy page, the main app calls the search service over HTTP. The service queries the database and returns the matching items as JSON.

## Credits

The search service was written by a teammate on the course project. I integrated it into this system: I connected it to the Buy page and the shared database, and set it up to run with Docker. See [its README](services/search-service/README.md).

## Work on the code

This needs Node.js 22.9 or later. Run the database and the search service in Docker, and the main app on your computer:

```bash
docker compose up -d --build --wait db search
npm install
npm start
```
