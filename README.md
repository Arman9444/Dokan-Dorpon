# Dokan Dorpon

*Dokan Dorpon* ("the shop's mirror") is a grocery demand and stock manager.

A web app for a small grocery shop. It keeps track of stock, sales, expiry dates and profit, and it
suggests how much to buy based on **festivals and seasons** in Bangladesh.

- Backend: **Go** (standard library + `modernc.org/sqlite`)
- Database: **SQLite** (one file: `grocery.db`)
- Frontend: plain **HTML + CSS + JavaScript** (`fetch()`), no frameworks and no CDN, so it **works offline**

> University project. The full explanation of every file, function, SQL query and built-in function is in
> [VIVA_GUIDE.md](VIVA_GUIDE.md).

---

## Features

| Tab | What it does |
|---|---|
| **Dashboard** | Today's income / profit / items sold, active festivals, low stock and expiry alerts, 12-month chart |
| **Products** | List, add and edit products, set a discount (0–90%), see the final price after discount |
| **Sell** | Sell a product with a quantity, live total, "not enough stock" error, last 15 sales |
| **Stock in** | Record a purchase: quantity, buy price, optional expiry date |
| **Reports** | Daily / monthly / yearly report per product: sold qty, income, cost, profit, totals, best product |
| **Suggestions** | How much to buy (festival + season aware), discount suggestions with an "Apply" button |
| **Festivals** | Add, edit and delete festivals: dates + a demand multiplier per category (e.g. Spice x3) |
Key rules:

- Stock changes in **only 3 ways**: a purchase (+), a sale (−), removing an expired batch (−). A new product starts with 0 stock.
- Every purchase is a **batch**. When we sell, the batch that **expires first is used first** (FEFO).
- Each sale saves **that day's buy price and sell price**, so old profit stays correct even if prices change later.
- Festivals live in the database. On the first run it gets Ramadan, Eid-ul-Fitr, Pohela Boishakh, Qurbani Eid and
  Durga Puja (2026–2027); the shop changes them in the **Festivals** tab. The Summer / Monsoon / Winter seasons are
  written in the code.

---

## Folder structure

```
dokan-dorpon/
├── go.mod            module grocery, go 1.22
├── go.sum
├── main.go           opens the database, registers routes, starts the server on :8080
├── helpers.go        small helpers for dates, rounding and JSON
├── database.go       creates the tables + sample data on the first run
├── products.go       list / add / edit products, set discount
├── sales.go          sell, recent sales, stock in, remove expired batch
├── demand.go         festivals + seasons, multiplier, buy suggestions, occasions
├── festivals.go      list / add / edit / delete festivals, default festivals on the first run
├── demo.go           demo mode: run the app as if today were another date (-today flag)
├── auth.go           owner login: password hash, session cookie, checkLogin before every request
├── suggestions.go    alerts (low stock, expiry) + discount suggestions
├── reports.go        daily / monthly / yearly report, chart data
├── static/
│   ├── index.html
│   ├── login.html    login page (has its own small script)
│   ├── style.css
│   ├── app.js
│   └── img/
│       └── shop.jpg  photo for the Dashboard banner and the login page
├── README.md
└── VIVA_GUIDE.md
```

---

## Install and run

### 1. Install Go

Download Go from https://go.dev/dl/ (**Go 1.22 or newer**). Open a new terminal and check:

```
go version
```

### 2. Go to the project folder

```
cd dokan-dorpon
```

(the folder that has `go.mod` in it)

### 3. Download the SQLite driver (once, needs internet)

**If you cloned the repo** (`go.mod` is already there):

```
go mod download
```

**If you are creating the project from zero:**

```
go mod init grocery
go mod edit -go=1.22
go get modernc.org/sqlite@v1.35.0
```

> **Why the fixed version `v1.35.0`?** The newest `modernc.org/sqlite` needs Go 1.26, and
> `go get modernc.org/sqlite` without a version changes the `go 1.22` line in `go.mod` to `go 1.26.0`.
> `v1.35.0` works with Go 1.22, and both of us get exactly the same version.
> So after cloning, **do not run `go get modernc.org/sqlite` without a version.**

### 4. Run

```
go run .
```

The terminal shows: `Server running at http://localhost:8080`

> The first build can take 1–2 minutes because the SQLite driver is big. Later builds are fast.

### 5. Open the browser

http://localhost:8080

Stop the server with **Ctrl + C** in the terminal.

### 6. Log in

The shop has **one owner account**. On the first run there is none yet, so the page says
**"Create the owner account"**: the username and password you type (at least 6 characters) become the owner's.
After that only they work. A login lasts 7 days, or until **Log out** (top right).

- The password is never saved, only a salted PBKDF2-SHA256 hash (600000 rounds) in the `owner` table.
- Every request goes through `checkLogin` in `auth.go`. Without a login, `/api/...` answers `401 Please log in first`
  and every page sends the browser to `login.html`.
- **Forgot the password?** Stop the server and run `go run . -reset-login`. Only the login is deleted, the shop data
  stays, and the page asks for a new owner account.
- Demo mode starts with a fresh database every time, so it asks for a new owner account every time too.

---

## Sample data

On the first run, `grocery.db` is created. If it has no products, the app adds **18 products and one year
(365 days) of sales**, so the reports and the chart show real spikes (spices before Qurbani Eid, ice cream in
summer, dates during Ramadan). Some items are set up on purpose for the demo:

- **Bread**: its batch is already expired → it shows in the expiry alert with a "Remove from stock" button
- **Milk**: expires in 2 days and stock is below min stock → low stock alert + 30% discount suggestion
- **Rooh Afza**: only sells during Ramadan → "No sale in the last 30 days" → 20% discount suggestion
- **Ice Cream Cup**: far too much stock → 10% discount suggestion

### Reset the sample data

Stop the server (Ctrl + C), delete `grocery.db`, then run `go run .` again. This also brings back the default
festivals and removes the ones you added. The owner login is deleted too, so the page asks for a new one.

```
# PowerShell
Remove-Item grocery.db

# Git Bash
rm grocery.db
```

---
## Demo mode: test festivals on any date

Festivals only show when their dates are near. To see one without waiting, start the server with a pretend date:

```
go run . -today=2026-10-15
```

The whole app then acts as if that day is today: the header (marked `(demo)`), buy suggestions, discounts,
expiry alerts, reports, and the sample data, which is made fresh around that date every time. Demo mode uses its own
database in the system's temp folder, so `grocery.db` is never touched. Stop with Ctrl + C, start again with
another date, or without `-today` for the normal app.

Good dates to try:

| `-today=` | What you will see |
|---|---|
| `2026-10-15` | Durga Puja is on: Sugar, Milk, Ghee x2, Soybean Oil x1.5. Sugar suggestion is about 67 kg (the example in the VIVA_GUIDE) |
| `2026-03-16` | Ramadan + Eid-ul-Fitr + Summer at the same time: Sugar gets both reasons (x1.5 × x2 = x3), Chola and Khejur x4. Pohela Boishakh is coming |
| `2026-05-14` | Qurbani Eid starts in 3 days, so only the last 4 of the 7 days get spices x3 and Onion/Potato/Oil x1.5. Cold Drinks x2 (Summer) |
| `2026-08-20` | Monsoon: Onion and Potato are bought for 14 days with "Low market supply". Durga Puja is coming |
| `2027-02-05` | Winter (Tea x1.5, Ice Cream x0.5) and Ramadan 2027 starts in 4 days |

To add your own festival, open the **Festivals** tab, give it a name, start and end date, and one row per
category (for example `Rice` x `3`). The effect only hits products whose category is exactly that name.
In demo mode the festival goes into the temporary demo database, so it is gone on the next start.

---

## API

| Method | URL | What it does |
|---|---|---|
| GET | `/api/products` | All products |
| POST | `/api/products` | Add a product |
| POST | `/api/products/update` | Edit a product |
| POST | `/api/products/discount` | Set discount (0–90) |
| POST | `/api/sales` | Sell |
| GET | `/api/sales/recent` | Last 15 sales |
| POST | `/api/purchases` | Stock in |
| POST | `/api/purchases/remove-expired` | Remove an expired batch |
| GET | `/api/report?period=2026-10-15` | Report (`2026-10-15` daily, `2026-10` monthly, `2026` yearly) |
| GET | `/api/chart?year=2026&product_id=3` | 12 months of chart data (`product_id` is optional) |
| GET | `/api/occasions` | Today's festivals/seasons and festivals in the next 60 days |
| GET | `/api/suggestions/buy` | How much to buy |
| GET | `/api/suggestions/discount` | Discount suggestions |
| GET | `/api/alerts` | Low stock + expiry alerts |
| GET | `/api/festivals` | All festivals, earliest first |
| POST | `/api/festivals` | Add a festival: `{"name","start","end","effects":{"Rice":3}}` |
| POST | `/api/festivals/update` | Edit a festival (same body + `id`) |
| POST | `/api/festivals/delete` | Delete a festival: `{"id":10}` |
| GET | `/api/login` | `{"has_owner":true,"username":"rahim"}`: `has_owner` is `false` on the first run; `username` is only filled in when logged in, else `""` (open without login) |
| POST | `/api/login` | Log in, or create the owner on the first run: `{"username","password"}` (open without login) |
| POST | `/api/logout` | Log out: deletes the session (open without login) |

Every other URL needs a login. With curl, log in once and keep the cookie in a file:
`curl -c cookie.txt -X POST -d '{"username":"rahim","password":"secret123"}' localhost:8080/api/login`,
then add `-b cookie.txt` to every other curl command.

On an error the server sends a plain text message (for example `Not enough stock. Only 5 left`) and the page
shows it. Request/response examples and curl tests are in
[VIVA_GUIDE.md](VIVA_GUIDE.md#14-api-reference-and-curl-tests).

---

## Our coding rules

We follow these rules to keep the code simple and easy to explain:

- Only the Go standard library + one outside package, `modernc.org/sqlite` (pure Go, so no gcc/CGO on Windows)
- `net/http` with Go 1.22 routing patterns (`"GET /api/products"`), no Gin/Echo/GORM
- Everything in `package main`, flat files, no sub-packages
- No goroutines, generics or interfaces written by us; short functions
- Every error is checked (`if err != nil { ... }`)
- Slices start as `[]T{}`, so the JSON is `[]` and not `null`
- Dates are stored as TEXT `"YYYY-MM-DD"`
- `db.SetMaxOpenConns(1)`, and `rows` are closed before the next query
- A transaction (`Begin` / `defer Rollback` / `Commit`) whenever more than one table changes
- All values go into SQL through `?` placeholders (protects against SQL injection)
- No CDN in the frontend, the chart is plain HTML/CSS bars

---

## Progress

We are building the project step by step. `go build` must pass after every step.

- [x] Docs: `README.md`, `VIVA_GUIDE.md`
- [x] Setup: `go.mod`, `main.go` (static file server only), `helpers.go`, `.gitignore` (`grocery.db`, `*.exe`)
- [x] `database.go`: tables + foreign keys
- [x] `products.go` + routes
- [x] `sales.go` (sell, recent sales, stock in, remove expired) + routes
- [x] `demand.go` (festivals, seasons, occasions, buy suggestions) + sample data in `database.go`
- [x] `suggestions.go` (alerts, discount suggestions)
- [x] `reports.go` (report, chart)
- [x] `static/index.html` + `static/style.css` (khata ledger pages, dark brand bar + sticky tab strip, photo banner, footer)
- [x] `static/app.js` (all tabs)
- [x] Full test: every API with curl + every tab in the browser

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `go is not recognized` | Close and reopen the terminal / VS Code after installing Go |
| `address already in use` (port 8080) | Another server is still running; stop it with Ctrl + C |
| Page looks half old and half new after a change | The browser still has old copies from before the server sent `Cache-Control: no-cache`. Press **Ctrl + Shift + R** once (**Cmd + Shift + R** on a Mac) |
| Windows Firewall popup | Click "Allow". Even if you cancel, `localhost` still works |
| `database is locked` | If the folder is inside OneDrive, OneDrive may lock `grocery.db` while syncing. Move the project out of OneDrive (e.g. `C:\projects\dokan-dorpon`) |
| Page not found / 404 | Run `go run .` from the project folder, because the server looks for `static/` there |
| No internet at the viva | Run `go build` once with internet before the viva; after that it works offline |

---

## Team

| | Part |
|---|---|
| **Member 1** | Products, Reports, Dashboard, database setup |
| **Member 2** | Sell, Stock in, Expiry, Festival demand, Suggestions |

File-by-file split: [VIVA_GUIDE.md](VIVA_GUIDE.md#16-who-does-what).

---

## Credits

Banner photo (`static/img/shop.jpg`): spice jars on a shop shelf by
[Zoshua Colah on Unsplash](https://unsplash.com/photos/PDBnKupmi7E), free to use under the
[Unsplash License](https://unsplash.com/license). It is saved in the project, so the page still works offline.
