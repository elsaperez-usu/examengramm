/* ============================================================
   EXAM SETTINGS: edit this file to change the exam behavior.
   ============================================================ */
window.CONFIG = {
  examTitle: "Advanced Spanish Grammar for Translation",
  examSubtitle: "Diagnostic Test · English ↔ Spanish",
  brand: "Elsa Pérez, PhD · CTIS",
  institution: "Center for Translation and Interpretation Studies · Utah State University",

  /* Where the report goes */
  reportEmail: "elsa.perez@usu.edu",

  /* How the report is sent:
       "formsubmit"  – free service, no account (activate once from the first email you receive)
       "appsscript"  – your own Google Apps Script (also logs every submission to a Google Sheet)
       "both"        – send through both, for redundancy                                        */
  submitMode: "formsubmit",
  formsubmitEndpoint: "https://formsubmit.co/ajax/elsa.perez@usu.edu",
  appsScriptUrl: "",   // paste the Web App URL here if you use apps-script/Code.gs

  /* Access codes. Store SHA-256 hashes only (generate them with tools/make-code.html).
     Codes are case-insensitive. Default code below: CTIS-GRAM-26                           */
  accessCodeHashes: [
    "07d1ad3e1ef17fb5e06cc3b78d6db1fc9cc13849c5e543a48db60e535e6e3379"
  ],

  /* Student ID format (USU A-number). Set to "" to accept any ID. */
  idPattern: "^[Aa]\\d{8}$",
  idLabel: "A-number",
  idPlaceholder: "A01234567",

  timeLimitMinutes: 120,          // 0 = no time limit
  showScoreToStudent: false,      // students see only a confirmation, not their score
  oneAttemptPerBrowser: true,     // blocks a second submission with the same code + ID on this browser
  blockPaste: true,               // no pasting into answer boxes
  requestFullscreen: true,        // asks for full screen when the exam starts; exits are logged

  /* Must match KEY_SALT in instructor-only/build_exam.py */
  keySalt: "ctis-adv-grammar-2026"
};
