import "./firebase.js";
import { 
  getAuth, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  updateProfile,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { 
  doc, 
  setDoc,
  serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const auth = getAuth();
let isLogin = true;

onAuthStateChanged(auth, (user) => {
  if (user && isLogin) {
    window.location.href = "dashboard.html";
  }
});


window.switchMode = function() {
  isLogin = !isLogin;
  document.getElementById("form-title").innerText = isLogin ? "Welcome Doctor" : "Doctor Registration";
  document.getElementById("form-subtitle").innerText = isLogin ? "Login to continue" : "Create your account";
  document.getElementById("submit-btn").innerText = isLogin ? "Sign In" : "Sign Up";
  document.getElementById("toggle").innerHTML = isLogin 
    ? `Don't have an account? <button type="button" class="link-btn" onclick="switchMode()">Sign Up</button>`
    : `Already have an account? <button type="button" class="link-btn" onclick="switchMode()">Sign In</button>`;
    
  document.getElementById("name-block").classList.toggle("hidden", isLogin);
  document.getElementById("clinic-block").classList.toggle("hidden", isLogin);
};

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;
  const btn = document.getElementById("submit-btn");

  btn.disabled = true;
  btn.innerText = "Processing...";

  try {
    const db = window.firebaseDB; // Wait for DB logic not strictly needed for Auth, but good for saving user data

    if (isLogin) {
      await signInWithEmailAndPassword(auth, email, password);
      // onAuthStateChanged handles redirect
    } else {
  // -------- SIGN UP --------
  const name = document.getElementById("doctorName").value.trim();
  const clinic = document.getElementById("clinicName").value.trim();

  if (!name || !clinic) {
    alert("Please enter Doctor Name and Clinic Name");
    btn.disabled = false;
    btn.innerText = "Sign Up";
    return;
  }

  // Create Auth user
  const cred = await createUserWithEmailAndPassword(auth, email, password);

  // Update Auth profile
  await updateProfile(cred.user, {
    displayName: name
  });

  // WAIT for Firestore
  let db = window.firebaseDB;
  let retry = 0;
  while (!db && retry < 10) {
    await new Promise(r => setTimeout(r, 300));
    db = window.firebaseDB;
    retry++;
  }

  if (!db) {
    throw new Error("Firestore not initialized");
  }

  // CREATE doctor document (THIS WAS MISSING)
  await setDoc(doc(db, "doctors", cred.user.uid), {
    name: name,
    clinic: clinic,
    email: email,
    uid: cred.user.uid,
    createdAt: serverTimestamp()
  });

  console.log("✅ Doctor document created");

  // Redirect ONLY after save
  window.location.href = "dashboard.html";
}

  } catch (error) {
    console.error(error);
    alert(error.message);
    btn.disabled = false;
    btn.innerText = isLogin ? "Sign In" : "Sign Up";
  }
});