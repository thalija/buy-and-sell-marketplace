# Buy and Sell Marketplace

A web app where people list things they want to sell and browse what others are selling. I built it for a software engineering course at Oregon State University.

![The Buy page showing search results](docs/buy.png)

Built with Node.js, Express, Handlebars and MariaDB. The search service uses TypeScript.

## Run it

You need Docker.

```bash
git clone https://github.com/thalija/buy-and-sell-marketplace.git
cd buy-and-sell-marketplace
cp .env.example .env
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env
docker compose up --build
```

Open http://localhost:3000 and log in with a demo account:

| Username | Password |
|---|---|
| `demo_seller` | `demo-password` |
| `demo_buyer` | `demo-password` |

To delete the database and start again, run `docker compose down -v`. Do this after an update that changes `db/schema.sql`.

## Try it

1. Log in as `demo_buyer`.
2. Click **Buy**, choose **Furniture** and search. A desk lamp and an office chair appear. Your own items are left out.
3. Click **Save** next to an item, then open **Wishlist** to see it.
4. Go to **Home**, then add, edit and delete an item.
5. Log out and register your own account.

## What works

- Log in and log out
- Add, edit and delete your own items
- Browse other people's items by category
- Save items to a wishlist
- Register a new account

## How it fits together

| Part | Folder | Built by |
|---|---|---|
| Main app | this folder | Ahmed Thalij |
| Search service | `services/search-service/` | A teammate |
| Database | `db/` | Ahmed Thalij |

When someone searches on the Buy page, the main app calls the search service over HTTP. The service queries the database and returns the matching items as JSON.

`docker compose up` starts all three parts. The database is created from `db/schema.sql` and filled with demo data from `db/seed.sql`. Settings come from `.env`, and `.env.example` lists them.

## Known limitations

Run this project only on your own computer for now. Still to do:

- Store sessions in the database. Restarting the app logs everyone out.
- Add HTTPS, which the app would need before going online

## Credits

The search service was written by a teammate on the course project. I integrated it into this system: I connected it to the Buy page and the shared database, and set it up to run with Docker. See [its README](services/search-service/README.md).

## Work on the code

This needs Node.js 22.9 or later. Run the database and the search service in Docker, and the main app on your computer:

```bash
docker compose up -d --build --wait db search
npm install
npm start
```

To run the tests, start the database and the search service as above, then:

```bash
npm install
npm test
```

The tests create their own users and remove them at the end. GitHub also runs them on every pull request.
