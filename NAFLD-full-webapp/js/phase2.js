import "./firebase.js"; 
import { 
    doc, getDoc, updateDoc, addDoc, collection, serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const urlParams = new URLSearchParams(window.location.search);
const patientId = urlParams.get("patientId");
// Change to 'let' so we can recover it if missing
let doctorId = urlParams.get("doctorId");
let reportId = urlParams.get("reportId");

// 1. Load Data
async function loadPatientData() {
    // Wait for Firebase DB and Auth to initialize
    if (!window.firebaseDB || !window.firebaseAuth) {
        console.log("Waiting for Firebase...");
        await new Promise(r => setTimeout(r, 500));
    }
    
    const db = window.firebaseDB;
    const auth = window.firebaseAuth;

    // FAILSAFE: If doctorId is missing from URL, get it from the logged-in user
    if (!doctorId && auth && auth.currentUser) {
        doctorId = auth.currentUser.uid;
        console.log("Recovered doctorId from Auth:", doctorId);
    }

    if (!patientId || !doctorId) {
        console.warn("Missing IDs:", { patientId, doctorId });
        document.getElementById("p-name").innerText = "Error: Missing Patient or Doctor ID";
        return;
    }

    try {
        const docSnap = await getDoc(doc(db, "doctors", doctorId, "patients", patientId));
        if (docSnap.exists()) {
            const data = docSnap.data();
            document.getElementById("p-name").innerText = data.name;
            document.getElementById("p-age").innerText = `Age: ${data.age}`;
            document.getElementById("p-gender").innerText = `Gender: ${data.gender}`;
            
            document.getElementById("p-nafld").innerText = `Phase 1: ${data.latestPrediction || "Pending"}`;
            document.getElementById("p-risk").innerText = `Risk: ${data.latestRisk || 0}%`;
        } else {
            console.error("Patient document does not exist.");
        }
    } catch (err) {
        console.error("Error loading patient:", err);
    }
}
loadPatientData();

// 2. Preview
const imageInput = document.getElementById("imageInput");
if (imageInput) {
    imageInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if(file) {
            const reader = new FileReader();
            reader.onload = (ev) => {
                const pBox = document.getElementById("previewBox");
                if(pBox) {
                    pBox.innerHTML = `<img src="${ev.target.result}" style="max-height:200px; border-radius:8px; box-shadow:0 4px 12px rgba(0,0,0,0.1);">`;
                }
            };
            reader.readAsDataURL(file);
        }
    });
}

// 3. Analyze
window.analyzeUltrasound = async function () {
    const db = window.firebaseDB;
    const resultBox = document.getElementById("stageResult");
    const nextBtn = document.getElementById("link-phase3");
    
    if (!imageInput || imageInput.files.length === 0) return alert("Please select an image first.");

    resultBox.style.display = "block";
    resultBox.innerHTML = "Processing image (FFT + CNN)...";
    resultBox.style.background = "#fff7ed";
    resultBox.style.color = "#c2410c";

    const formData = new FormData();
    formData.append("images", imageInput.files[0]);

    try {
        const res = await fetch("http://127.0.0.1:5000/predict_ultrasound", { method: "POST", body: formData });
        const data = await res.json();

        if (data.error) throw new Error(data.error);

        // Success Display
        resultBox.innerHTML = `<h3 style="margin:0">Prediction: ${data.stage}</h3>`;
        resultBox.style.background = "#ecfdf5";
        resultBox.style.color = "#047857";

        // Save
        if (patientId && doctorId) {
            if (reportId) {
                await updateDoc(doc(db, "doctors", doctorId, "patients", patientId, "reports", reportId), { 
                    ultrasoundStage: data.stage 
                });
                console.log("Report updated.");
            } else {
                 // Fallback if no reportId provided (direct Phase 2 access)
                 const newRep = await addDoc(collection(db, "doctors", doctorId, "patients", patientId, "reports"), {
                     ultrasoundStage: data.stage,
                     reportDate: new Date().toISOString().split('T')[0],
                     createdAt: serverTimestamp(),
                     note: "Phase 2 Direct Upload"
                 });
                 reportId = newRep.id;
            }
            
            // Enable Next Button
            if (nextBtn) {
                nextBtn.href = `phase3.html?patientId=${patientId}&reportId=${reportId}`;
                nextBtn.style.visibility = "visible";
            }
        } else {
            console.warn("Cannot save: Missing IDs");
        }

    } catch (err) {
        console.error(err);
        resultBox.innerHTML = `Error: ${err.message}`;
        resultBox.style.background = "#fef2f2";
        resultBox.style.color = "#b91c1c";
    }
};