import "./firebase.js";
import { 
  getAuth, 
  onAuthStateChanged, 
  signOut 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { 
  collection, 
  addDoc, 
  query, 
  onSnapshot, 
  serverTimestamp,
  doc as fsDoc,
  getDoc,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";


const auth = getAuth();

// --- Auth Check ---
onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  const db = window.firebaseDB;
  if (!db) {
    console.error("Firestore not initialized");
    return;
  }

  loadDoctorProfile(db, user.uid);
  loadPatients(user.uid);
});

async function loadDoctorProfile(db, uid) {
  try {
    const ref = fsDoc(db, "doctors", uid);
    const snap = await getDoc(ref);

    let doctor = "Unknown";
    let clinic = "";

    if (snap.exists()) {
      const data = snap.data();
      doctor = data.name || "Unknown";
      clinic = data.clinic || "";
    }

    document.getElementById("doctorName").innerText = `Dr. ${doctor}`;
document.getElementById("clinicName").innerText = clinic;


  } catch (err) {
    console.error("Doctor profile load failed:", err);
  }
}


// --- Load Patients (Safe Mode) ---
async function loadPatients(doctorId) {
  // Wait for DB
  if (!window.firebaseDB) await new Promise(r => setTimeout(r, 500));
  const db = window.firebaseDB;

  const q = query(collection(db, "doctors", doctorId, "patients"));
  
  const list = document.getElementById("patients-list");
  
  onSnapshot(q, (snapshot) => {
    list.innerHTML = "";
    if (snapshot.empty) {
      list.innerHTML = "<p>No patients found. Add one to get started.</p>";
      return;
    }

    snapshot.forEach((patientDoc) => {
      const p = patientDoc.data();
      // Risk Color Logic
      let riskColor = "gray";
      let riskText = "Pending Analysis";
      
      if (p.latestRisk !== undefined) {
          if (p.latestRisk > 50) {
              riskColor = "#dc2626"; // Red
              riskText = `High Risk (${p.latestRisk}%)`;
          } else {
              riskColor = "#059669"; // Green
              riskText = `Low Risk (${p.latestRisk}%)`;
          }
      }

      const card = document.createElement("div");
      card.className = "patient-card";
      card.addEventListener("click", () => {
  window.location.href = `patient-detail.html?id=${patientDoc.id}`;
});

card.innerHTML = `
  <div class="menu-wrapper">
    <button class="menu-btn">⋮</button>
    <div class="menu-dropdown hidden">
      <div class="menu-item delete">Delete</div>
    </div>
  </div>

  <div class="patient-card-inner">
    <div class="pc-left">
      <h3>${p.name}</h3>
      <div class="age-text">${p.age} yrs • ${p.gender}</div>
    </div>

    <div class="pc-right">
      <div class="risk-text" style="color:${riskColor}">${riskText}</div>
      <div class="click-text">Click to view</div>
    </div>
  </div>
`;

const menuBtn = card.querySelector(".menu-btn");
const dropdown = card.querySelector(".menu-dropdown");
const deleteBtn = card.querySelector(".delete");

menuBtn.onclick = (e) => {
  e.stopPropagation();
  dropdown.classList.toggle("hidden");
};

deleteBtn.onclick = async (e) => {
  e.stopPropagation();
  e.preventDefault();

  if (!confirm("Delete this patient?")) return;

  try {
    const db = window.firebaseDB;
    const user = auth.currentUser;

    await deleteDoc(
      fsDoc(db, "doctors", user.uid, "patients", patientDoc.id)
    );

    console.log("Deleted patient:", patientDoc.id);
  } catch (err) {
    console.error("Delete failed:", err);
    alert("Delete failed. Check console.");
  }
};


      list.appendChild(card);
    });
  });
}

// --- Add Patient Modal ---
const modal = document.getElementById("modal");
const addBtn = document.getElementById("add-btn");
const cancelBtn = document.getElementById("cancel-btn");

addBtn.onclick = () => modal.classList.remove("hidden");
cancelBtn.onclick = () => modal.classList.add("hidden");

document.getElementById("add-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const db = window.firebaseDB;
  const user = auth.currentUser;
  
  if (!user || !db) return;

  const formData = new FormData(e.target);
  const data = Object.fromEntries(formData.entries());

  try {
    await addDoc(collection(db, "doctors", user.uid, "patients"), {
      ...data,
      createdAt: serverTimestamp(),
      latestRisk: 0,
      latestPrediction: "Pending"
    });
    modal.classList.add("hidden");
    e.target.reset();
  } catch (error) {
    console.error("Error adding patient:", error);
    alert("Could not save patient.");
  }
});



document.getElementById("signout-btn").onclick = () => signOut(auth);