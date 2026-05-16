import "./firebase.js";
import { 
  getAuth, 
  onAuthStateChanged, 
  signOut 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { 
  doc, 
  getDoc, 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  orderBy,
  serverTimestamp,
  updateDoc 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const auth = getAuth();
// REMOVED: const db = window.firebaseDB; (This was causing the error)

// URL Params
const params = new URLSearchParams(window.location.search);
const patientId = params.get("id");
let doctorId = null;
let patientData = null;

if (!patientId) {
  alert("No patient ID provided!");
  window.location.href = "dashboard.html";
}

// --- Auth & Init ---
onAuthStateChanged(auth, async (user) => {
  if (user) {
    doctorId = user.uid;
    loadDoctorInfo(user.uid);
    await loadPatientInfo(user.uid);
    loadReports(user.uid);
  } else {
    window.location.href = "login.html";
  }
});

async function loadDoctorInfo(uid) {
  const db = window.firebaseDB; // Access DB here
  if (!db) return;
  const docSnap = await getDoc(doc(db, "doctors", uid));
  if (docSnap.exists()) {
    const data = docSnap.data();
    document.getElementById("doctor-info").innerText = `Dr. ${data.name || "Unknown"}`;
  }
}

async function loadPatientInfo(uid) {
  const db = window.firebaseDB; // Access DB here
  if (!db) return;
  const docRef = doc(db, "doctors", uid, "patients", patientId);
  const docSnap = await getDoc(docRef);
  if (docSnap.exists()) {
    patientData = docSnap.data();
    const infoDiv = document.getElementById("patient-info");
    infoDiv.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:start;">
        <div>
            <h1 style="margin:0; font-size:1.8rem; color:#1e3a8a;">${patientData.name}</h1>
            <p style="color:#64748b; margin-top:5px;">
                <strong>Age:</strong> ${patientData.age} &nbsp;|&nbsp; 
                <strong>Gender:</strong> ${patientData.gender} &nbsp;|&nbsp; 
                <strong>ID:</strong> ${patientId.substring(0,6)}...
            </p>
        </div>
      </div>
    `;
  } else {
    alert("Patient not found.");
    window.location.href = "dashboard.html";
  }
}

function loadReports(uid) {
  const db = window.firebaseDB; // Access DB here
  if (!db) return;

  const q = query(
    collection(db, "doctors", uid, "patients", patientId, "reports"),
    orderBy("reportDate", "desc")
  );

  onSnapshot(q, (snapshot) => {
    const list = document.getElementById("reports-list");
    list.innerHTML = "";

    if (snapshot.empty) {
      list.innerHTML = `<p style="color:#94a3b8; text-align:center; padding:20px;">No clinical reports yet.</p>`;
      return;
    }

    snapshot.forEach((docSnap) => {
      const r = docSnap.data();
      const rid = docSnap.id;
      
      let statusTag = `<span class="tag tag-green">Low Risk</span>`;
      if (r.prediction === "NAFLD Detected" || r.riskScore > 50) {
        statusTag = `<span class="tag tag-red">High Risk</span>`;
      }

      let ultrasoundBtn = "";
      if (r.ultrasoundStage) {
        ultrasoundBtn = `
          <div style="text-align:right;">
             <div style="font-size:0.85rem; color:#059669; font-weight:bold; margin-bottom:5px;">
               USG Stage: ${r.ultrasoundStage}
             </div>
             <a href="phase3.html?patientId=${patientId}&reportId=${rid}" class="btn-secondary" style="font-size:0.8rem; text-decoration:none;">View Risk Forecast →</a>
          </div>`;
      } else {
        // Includes doctorId to prevent the Phase 2 error
        ultrasoundBtn = `
          <a href="phase2.html?patientId=${patientId}&doctorId=${doctorId}&reportId=${rid}" 
             class="btn-add" 
             style="text-decoration:none; background:#4f46e5;">
             Start Ultrasound (Phase 2)
          </a>`;
      }

      const html = `
        <div class="report-card">
          <div class="report-info">
            <h4>${r.reportDate} ${statusTag}</h4>
            <div class="report-meta">
              Risk: <strong>${r.riskScore}%</strong> | Prediction: ${r.prediction || "N/A"}<br>
              <small>BMI: ${r.bmi} | ALT: ${r.alt}</small>
            </div>
          </div>
          ${ultrasoundBtn}
        </div>
      `;
      list.innerHTML += html;
    });
  });
}

// Modal & Form Logic
const modal = document.getElementById("report-modal");
document.getElementById("add-report-btn").addEventListener("click", () => {
  if(!patientData) return alert("Patient data loading...");
  document.querySelector("input[name='reportDate']").value = new Date().toISOString().split('T')[0];
  modal.classList.remove("hidden");
});

document.getElementById("close-modal").addEventListener("click", () => {
  modal.classList.add("hidden");
});

document.getElementById("report-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const db = window.firebaseDB; // Access DB here
  if (!db) return alert("Database not ready");

  const btn = document.getElementById("save-btn");
  const errBox = document.getElementById("modal-error");
  
  btn.innerText = "Analyzing...";
  btn.disabled = true;
  errBox.style.display = 'none';

  const formData = new FormData(e.target);
  const data = Object.fromEntries(formData.entries());

  const apiPayload = {
    ...data,
    age: patientData.age,
    gender: patientData.gender
  };

  try {
    const response = await fetch("http://127.0.0.1:5000/predict_clinical", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(apiPayload)
    });

    if (!response.ok) throw new Error("Backend API Failed");
    
    const result = await response.json();

    await addDoc(collection(db, "doctors", doctorId, "patients", patientId, "reports"), {
      ...data,
      prediction: result.prediction || "Unknown",
      riskScore: result.risk_score || 0,
      createdAt: serverTimestamp()
    });

    await updateDoc(doc(db, "doctors", doctorId, "patients", patientId), {
        latestRisk: result.risk_score || 0,
        latestPrediction: result.prediction || "Unknown"
    });

    modal.classList.add("hidden");
    e.target.reset();

  } catch (error) {
    console.error(error);
    errBox.innerText = "Error: Could not connect to analysis server. Is Python running?";
    errBox.style.display = 'block';
  } finally {
    btn.innerText = "Analyze & Save Report";
    btn.disabled = false;
  }
});

document.getElementById("signout-btn").addEventListener("click", () => {
  signOut(auth).then(() => window.location.href = "login.html");
});