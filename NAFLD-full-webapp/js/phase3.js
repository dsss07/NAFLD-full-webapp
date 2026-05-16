import "./firebase.js";
import { 
  doc, getDoc 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const urlParams = new URLSearchParams(window.location.search);
const patientId = urlParams.get("patientId");

// State to hold visits
let visits = [];

// 1. Render Input Fields (Matching your Screenshot/HTML Table)
const inputContainer = document.getElementById("inputs");

// The fields observed in your "image_37c438.png" and phase3.html table
const fields = [
    "Age", 
    "Male (1=Y, 0=N)", 
    "BMI", 
    "HDL", 
    "Cholesterol", 
    "SBP", 
    "DBP", 
    "Smoker (1=Y, 0=N)", 
    "FIB-4"
]; 

// Map friendly names to the specific JSON keys your Phase 3 model likely expects
const keyMap = {
    "Age": "age",
    "Male (1=Y, 0=N)": "male",
    "BMI": "bmi",
    "HDL": "hdl",
    "Cholesterol": "chol",
    "SBP": "sbp",
    "DBP": "dbp",
    "Smoker (1=Y, 0=N)": "smoke",
    "FIB-4": "fib4"
};

if (inputContainer) {
    inputContainer.innerHTML = "";
    // Adjust grid columns if necessary in CSS, but this fills the existing container
    fields.forEach(f => {
        const div = document.createElement("div");
        div.innerHTML = `
            <label style="display:block; font-size:0.75rem; font-weight:600; color:#475569; margin-bottom:4px;">${f}</label>
            <input type="number" step="0.01" id="in-${keyMap[f]}" style="width:100%; padding:8px; border:1px solid #cbd5e1; border-radius:6px;">
        `;
        inputContainer.appendChild(div);
    });
}

// 2. Load Patient Data (Auto-fill Age if available)
async function loadPatient() {
    if (!window.firebaseDB) await new Promise(r => setTimeout(r, 500));
    const db = window.firebaseDB;
    // (Optional) Pre-fill logic could go here if you want to pull Age/Gender from Firestore
}

// 3. Handle "Save Entry"
const saveBtn = document.getElementById("saveEntryBtn");
if (saveBtn) {
    saveBtn.addEventListener("click", () => {
        const entry = {};
        let valid = true;
        
        // Collect data
        Object.values(keyMap).forEach(k => {
            const el = document.getElementById(`in-${k}`);
            if (!el || !el.value) valid = false;
            else entry[k] = parseFloat(el.value);
        });

        if (!valid) return alert("Please fill all fields (Age through FIB-4) for this visit.");

        visits.push(entry);
        renderTable();
        
        // Enable Predict button if we have at least 2 visits
        const btn = document.getElementById("predictVarBtn");
        if (visits.length >= 2) {
            btn.disabled = false;
            btn.classList.add("primary");
            btn.innerText = "Predict Risk (Sequence)";
        }
    });
}

// 4. Render Table (Matches the HTML headers: #, age, male, bmi, hdl, chol, sbp, dbp, smoke, fib4)
function renderTable() {
    const tbody = document.querySelector("#entriesTable tbody");
    if (!tbody) return;
    
    tbody.innerHTML = "";
    visits.forEach((v, i) => {
        const row = `<tr>
            <td>${i + 1}</td>
            <td>${v.age}</td>
            <td>${v.male}</td>
            <td>${v.bmi}</td>
            <td>${v.hdl}</td>
            <td>${v.chol}</td>
            <td>${v.sbp}</td>
            <td>${v.dbp}</td>
            <td>${v.smoke}</td>
            <td>${v.fib4}</td>
            <td><button onclick="removeVisit(${i})" style="color:red; background:none; border:none; cursor:pointer;">×</button></td>
        </tr>`;
        tbody.innerHTML += row;
    });
}

window.removeVisit = function(index) {
    visits.splice(index, 1);
    renderTable();
};

const clearBtn = document.getElementById("clearEntriesBtn");
if (clearBtn) {
    clearBtn.addEventListener("click", () => {
        visits = [];
        renderTable();
    });
}

// 5. Predict Logic
const predictBtn = document.getElementById("predictVarBtn");
if (predictBtn) {
    predictBtn.addEventListener("click", async () => {
        const spinner = document.getElementById("varSpinner");
        const resLabel = document.getElementById("varResultLabel");
        const rawBox = document.getElementById("varRawJson");
        const card = document.getElementById("varResultCard");

        spinner.hidden = false;
        card.style.display = "block";
        resLabel.innerText = "Calculating...";

        try {
            // Send the LAST visit (or handle sequence in Python)
            const latestVisit = visits[visits.length - 1];

            // Ensure your app.py /predict_phase3 is updated to expect these keys:
            // age, male, bmi, hdl, chol, sbp, dbp, smoke, fib4
            const response = await fetch("http://127.0.0.1:5000/predict_phase3", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(latestVisit)
            });

            const data = await response.json();
            
            if (data.error) throw new Error(data.error);

            resLabel.innerHTML = `<span style="font-size:1.5rem; color:${data.risk_label.includes("High") ? "red" : "green"}">${data.risk_label}</span> (${data.risk_probability})`;
            rawBox.innerText = JSON.stringify(data, null, 2);
            rawBox.style.display = "block";

        } catch (err) {
            console.error(err);
            resLabel.innerText = "Error: " + err.message;
        } finally {
            spinner.hidden = true;
        }
    });
}