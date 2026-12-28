import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getDatabase} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
const app=initializeApp({apiKey:"AIzaSyCeTO-EP7CoQyFrbEpsc5QF-qW3ST3IGTo",authDomain:"asentas-4fda5.firebaseapp.com",databaseURL:"https://asentas-4fda5-default-rtdb.asia-southeast1.firebasedatabase.app",projectId:"asentas-4fda5",storageBucket:"asentas-4fda5.appspot.com"});
export const auth=getAuth(app), db=getDatabase(app);
