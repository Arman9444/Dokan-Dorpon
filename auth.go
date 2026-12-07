package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
)

const (
	passwordRounds=600000
	sessionDays=7
)

type LoginRequest struct{
	Username string `json:"username"`
	Password string `json:"password"`
}

func randomHex(n int) (string,error){
	buf:=make([]byte,n)
	_,err:=rand.Read(buf)
	if(err!=nil){
		return "",err
	}
	return hex.EncodeToString(buf),nil
}

func hashPassword(password string,salt string) string{
	mac:=hmac.New(sha256.New,[]byte(password))
	mac.Write([]byte(salt))
	mac.Write([]byte{0,0,0,1})
	sum:=mac.Sum(nil)
	out:=make([]byte,len(sum))
	copy(out,sum)
	for i:=1;i<passwordRounds;i++{
		mac.Reset()
		mac.Write(sum)
		sum=mac.Sum(sum[:0])
		for j:=range out{
			out[j]^=sum[j]
		}
	}
	return hex.EncodeToString(out)
}

func ownerExists() (bool,error){
	var count int
	err:=db.QueryRow("SELECT COUNT(*) FROM owner").Scan(&count)
	return count>0,err
}

func createOwner(username,password string) error{
	salt,err:=randomHex(16)
	if(err!=nil){
		return err
	}
	_,err=db.Exec("INSERT INTO owner (id, username, salt, password_hash) VALUES (1, ?, ?, ?)",
		username,salt,hashPassword(password,salt))
	return err
}

func ownerFromEnv(){
	username:=strings.TrimSpace(os.Getenv("OWNER_USERNAME"))
	password:=os.Getenv("OWNER_PASSWORD")
	if(username=="" || password==""){
		return
	}
	if(len(password)<6){
		log.Fatal("OWNER_PASSWORD needs at least 6 characters")
	}
	exists,err:=ownerExists()
	if(err!=nil){
		log.Fatal(err)
	}
	if(!exists){
		err=createOwner(username,password)
		if(err!=nil){
			log.Fatal(err)
		}
	}
}

func passwordMatches(username,password string) (bool,error){
	var salt,savedHash string
	err:=db.QueryRow("SELECT salt, password_hash FROM owner WHERE username = ?",username).Scan(&salt,&savedHash)
	if(err==sql.ErrNoRows){
		return false,nil
	}
	if(err!=nil){
		return false,err
	}
	typedHash:=hashPassword(password,salt)
	return subtle.ConstantTimeCompare([]byte(typedHash),[]byte(savedHash))==1,nil
}

func startSession(w http.ResponseWriter) error{
	token,err:=randomHex(32)
	if(err!=nil){
		return err
	}
	_,err=db.Exec("DELETE FROM sessions WHERE created <= ?",daysFromToday(-sessionDays))
	if(err!=nil){
		return err
	}
	_,err=db.Exec("INSERT INTO sessions (token, created) VALUES (?, ?)",token,today())
	if(err!=nil){
		return err
	}
	http.SetCookie(w,&http.Cookie{
		Name: "session",
		Value: token,
		Path: "/",
		MaxAge: sessionDays*24*60*60,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	})
	return nil
}

func isLoggedIn(r *http.Request) bool{
	cookie,err:=r.Cookie("session")
	if(err!=nil){
		return false
	}
	var count int
	err=db.QueryRow("SELECT COUNT(*) FROM sessions WHERE token = ? AND created > ?",
		cookie.Value,daysFromToday(-sessionDays)).Scan(&count)
	if(err!=nil){
		log.Println("could not check the session:",err)
		return false
	}
	return count>0
}

func loginStatus(w http.ResponseWriter,r *http.Request){
	exists,err:=ownerExists()
	if(err!=nil){
		http.Error(w,err.Error(),http.StatusInternalServerError)
		return
	}
	username:=""
	if(isLoggedIn(r)){
		err=db.QueryRow("SELECT username FROM owner WHERE id = 1").Scan(&username)
		if(err!=nil){
			http.Error(w,err.Error(),http.StatusInternalServerError)
			return
		}
	}
	writeJSON(w,map[string]any{"has_owner": exists,"username": username})
}

func login(w http.ResponseWriter,r *http.Request){
	var req LoginRequest
	if(!readJSON(w,r,&req)){
		return
	}
	req.Username=strings.TrimSpace(req.Username)

	exists,err:=ownerExists()
	if(err!=nil){
		http.Error(w,err.Error(),http.StatusInternalServerError)
		return
	}

	if(!exists){
		if(req.Username=="" || len(req.Password)<6){
			http.Error(w,"Pick a username and a password of at least 6 characters",http.StatusBadRequest)
			return
		}
		err=createOwner(req.Username,req.Password)
		if(err!=nil){
			http.Error(w,err.Error(),http.StatusInternalServerError)
			return
		}
	}else{
		ok,err:=passwordMatches(req.Username,req.Password)
		if(err!=nil){
			http.Error(w,err.Error(),http.StatusInternalServerError)
			return
		}
		if(!ok){
			http.Error(w,"Wrong username or password",http.StatusUnauthorized)
			return
		}
	}

	err=startSession(w)
	if(err!=nil){
		http.Error(w,err.Error(),http.StatusInternalServerError)
		return
	}
	writeJSON(w,map[string]string{"message": "Logged in"})
}

func logout(w http.ResponseWriter,r *http.Request){
	cookie,err:=r.Cookie("session")
	if(err==nil){
		_,err=db.Exec("DELETE FROM sessions WHERE token = ?",cookie.Value)
		if(err!=nil){
			http.Error(w,err.Error(),http.StatusInternalServerError)
			return
		}
	}
	http.SetCookie(w,&http.Cookie{Name: "session",Value: "",Path: "/",MaxAge: -1})
	writeJSON(w,map[string]string{"message": "Logged out"})
}

func checkLogin(w http.ResponseWriter,r *http.Request){
	path:=r.URL.Path
	// The pictures in img/ are open too: the login page shows the shop photo.
	// An img/ path may not contain "..": "/img/%2e%2e/app.js" would otherwise climb out of img/.
	picture:=strings.HasPrefix(path,"/img/") && !strings.Contains(path,"..")
	open:=path=="/login.html" || path=="/style.css" || picture || path=="/api/login" || path=="/api/logout"
	if(open || isLoggedIn(r)){
		http.DefaultServeMux.ServeHTTP(w,r)
		return
	}
	if(strings.HasPrefix(path,"/api/")){
		http.Error(w,"Please log in first",http.StatusUnauthorized)
		return
	}
	http.Redirect(w,r,"/login.html",http.StatusSeeOther)
}

func resetLogin(){
	tx,err:=db.Begin()
	if(err!=nil){
		log.Fatal(err)
	}
	defer tx.Rollback()

	_,err=tx.Exec("DELETE FROM sessions; DELETE FROM owner")
	if(err!=nil){
		log.Fatal(err)
	}
	err=tx.Commit()
	if(err!=nil){
		log.Fatal(err)
	}
	fmt.Println("Login reset: open the page and create a new owner account")
}
