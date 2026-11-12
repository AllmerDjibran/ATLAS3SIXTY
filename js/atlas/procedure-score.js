// ==========================================
// PENILAIAN SIMULASI PROSEDUR. Port baris demi baris js/frontend/procedure-sim.js:758-784 aplikasi,
// tanpa DOM dan tanpa state global supaya bisa diuji.
// psScore(scenario, stepResults, timedOut) -> { score, passed, outOfOrder }
// stepResults[i] = { completed, wrongAttempts, inOrder }; inOrder = semua langkah sebelumnya sudah selesai
// saat langkah ini diselesaikan (procedure-sim.js:581-590).
// ==========================================
function psScore(sc, stepResults, timedOut) {
  const steps = sc.steps || [];
  const reqSteps = steps.filter((s) => s.required !== false);
  const doneReq = stepResults.filter((r, i) => steps[i]?.required !== false && r.completed).length;

  let score = reqSteps.length ? Math.round(doneReq / reqSteps.length * 100) : 100;
  const wrongTotal = stepResults.reduce((a, r) => a + (r.wrongAttempts || 0), 0);
  const penalty = sc.grading?.wrongPenalty ?? 0;
  score = Math.max(0, score - wrongTotal * penalty);

  const seqPenalty = sc.grading?.sequencePenalty ?? 0;
  const outOfOrder = stepResults.filter((r, i) =>
    r.completed && steps[i]?.required !== false &&
    steps[i]?.execution !== 'parallel' && r.inOrder === false
  ).length;
  score = Math.max(0, score - outOfOrder * seqPenalty);

  if (timedOut && sc.timing?.limitMinutes) {
    const timePenalty = sc.grading?.timePenalty ?? 0;
    score = Math.max(0, score - timePenalty);
  }

  const timedOutFail = !!timedOut && !!sc.timing?.limitMinutes;
  const passed = !timedOutFail && score >= (sc.grading?.passingScore ?? 80);
  return { score, passed, outOfOrder };
}

// Langkah pertama yang bermasalah dalam satu run (salah pilih, tidak urut, atau langkah wajib yang belum
// selesai); langkah opsional yang dilewati bukan masalah. -1 bila tidak ada.
function psFirstProblem(stepResults, steps = []) {
  return stepResults.findIndex((r, i) => (r.wrongAttempts || 0) > 0 || r.inOrder === false || (!r.completed && steps[i]?.required !== false));
}
window.psScore = psScore;
window.psFirstProblem = psFirstProblem;
