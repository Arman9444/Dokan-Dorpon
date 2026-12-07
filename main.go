package main

import (
	"fmt"
	"log"
	"net/http"
	"os"
	"flag" //giving extra option to terminal (like go run . -today=2026-05-14)
	

)

func main() {
	//

	demoDate:=flag.String("today","","demo mode: pretent today is this date, like 2026-05-14")
	reset:=flag.Bool("reset-login",false,"delete the owner account; the next login creates a new one")
	flag.Parse()//reading flag from terminal
	fileName:=os.Getenv("DB_FILE")
	if(fileName==""){
		fileName="grocery.db"
	}
	if(*demoDate!=""){
		fileName=startDemo(*demoDate)
	}
	openDatabase(fileName)
	createTables()
	if(*reset){
		resetLogin()
	}
	ownerFromEnv()
	insertDefaultFestivals()
	insertSampleData()

	http.HandleFunc("GET /api/login",loginStatus)
	http.HandleFunc("POST /api/login",login)
	http.HandleFunc("POST /api/logout",logout)

	http.HandleFunc("GET /api/products", listProducts)
	http.HandleFunc("POST /api/products", addProduct)
	http.HandleFunc("POST /api/products/update", updateProduct)
	http.HandleFunc("POST /api/products/discount", setDiscount)

	http.HandleFunc("GET /api/report", getReport)
	http.HandleFunc("GET /api/chart", getChart)

	http.HandleFunc("POST /api/sales", addSale)
	http.HandleFunc("GET /api/sales/recent", recentSales)
	http.HandleFunc("POST /api/purchases", addPurchase)
	http.HandleFunc("POST /api/purchases/remove-expired", removeExpired)


	http.HandleFunc("GET /api/festivals", listFestivals)
	http.HandleFunc("POST /api/festivals", addFestival)
	http.HandleFunc("POST /api/festivals/update", updateFestival)
	http.HandleFunc("POST /api/festivals/delete", deleteFestival)


	http.HandleFunc("GET /api/occasions", getOccasions)
	http.HandleFunc("GET /api/suggestions/buy", buySuggestions)
	http.HandleFunc("GET /api/suggestions/discount", discountSuggestions)
	http.HandleFunc("GET /api/alerts", getAlerts)

	// Serve everything inside the static/ folder.
	// http.FileServer returns a handler that reads files from the given directory.
	// A request for "/" automatically maps to "static/index.html".
	fs := http.FileServer(http.Dir("static"))
	http.HandleFunc("GET /",func(w http.ResponseWriter,r *http.Request){
	// "no-cache": the browser must ask us before it uses a copy of a file it saved earlier.
	// An unchanged file only costs a short "304 Not Modified" answer. Without it the browser may
	// keep an old index.html and app.js for hours after a change, next to a new style.css.
	w.Header().Set("Cache-Control","no-cache")
	fs.ServeHTTP(w,r)
	})

	port:=os.Getenv("PORT")
	if(port==""){
		port="8080"
	}
	fmt.Println("Server running at http://localhost:"+port)
	log.Fatal(http.ListenAndServe(":"+port,http.HandlerFunc(checkLogin)))
}
