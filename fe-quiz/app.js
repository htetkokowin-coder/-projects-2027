"use strict";
/* FE 科目A クイズ — ロジック部は Node でもテストできるよう純粋関数に分離 */

function shuffle(arr, rand) {
  const r = rand || Math.random;
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 選択肢をシャッフルし、正解の新しい位置を追跡する
function prepareQuestion(q, rand) {
  const order = shuffle(q.choices.map((_, i) => i), rand);
  return {
    id: q.id, cat: q.cat, q: q.q, exp: q.exp,
    choices: order.map((i) => q.choices[i]),
    answer: order.indexOf(q.answer),
  };
}

function grade(questions, answers) {
  let correct = 0;
  const wrongIds = [];
  questions.forEach((q, i) => {
    if (answers[i] === q.answer) correct++;
    else wrongIds.push(q.id);
  });
  return { correct, total: questions.length, rate: questions.length ? Math.round((correct / questions.length) * 100) : 0, wrongIds };
}

function categoryStats(questions, answers) {
  const map = {};
  questions.forEach((q, i) => {
    if (!map[q.cat]) map[q.cat] = { cat: q.cat, correct: 0, total: 0 };
    map[q.cat].total++;
    if (answers[i] === q.answer) map[q.cat].correct++;
  });
  return Object.values(map).sort((a, b) => a.cat.localeCompare(b.cat, "ja"));
}

function formatTime(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return m + ":" + String(s).padStart(2, "0");
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { shuffle, prepareQuestion, grade, categoryStats, formatTime };
}

/* ---------- ブラウザ用 UI ---------- */
if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);
  const LS_WRONG = "fe-quiz-wrong-ids";
  const LS_BEST = "fe-quiz-best";
  let quiz = [], answers = [], current = 0, timer = null, elapsed = 0, locked = false;

  const loadWrong = () => { try { return JSON.parse(localStorage.getItem(LS_WRONG)) || []; } catch { return []; } };
  const saveWrong = (ids) => { try { localStorage.setItem(LS_WRONG, JSON.stringify(ids)); } catch {} };

  function show(screen) {
    ["screen-home", "screen-quiz", "screen-result"].forEach((s) => { $(s).hidden = s !== screen; });
  }

  function refreshHome() {
    const wrong = loadWrong();
    $("wrong-count").textContent = wrong.length;
    $("btn-review").disabled = wrong.length === 0;
    let best = null;
    try { best = JSON.parse(localStorage.getItem(LS_BEST)); } catch {}
    $("best").textContent = best ? `自己ベスト: ${best.correct} / ${best.total} 問（${best.rate}%）` : "まだ記録がありません。まずは10問から！";
    const cats = [...new Set(QUESTIONS.map((q) => q.cat))];
    $("cat-list").innerHTML = cats.map((c) => {
      const n = QUESTIONS.filter((q) => q.cat === c).length;
      return `<button class="chip" data-cat="${c}">${c}（${n}問）</button>`;
    }).join("");
    document.querySelectorAll("#cat-list .chip").forEach((b) =>
      b.addEventListener("click", () => start(QUESTIONS.filter((q) => q.cat === b.dataset.cat))));
  }

  function start(pool) {
    if (!pool.length) return;
    quiz = shuffle(pool).map((q) => prepareQuestion(q));
    answers = new Array(quiz.length).fill(-1);
    current = 0; elapsed = 0;
    clearInterval(timer);
    timer = setInterval(() => { elapsed++; $("timer").textContent = formatTime(elapsed); }, 1000);
    $("timer").textContent = "0:00";
    show("screen-quiz");
    renderQuestion();
  }

  function renderQuestion() {
    locked = false;
    const q = quiz[current];
    $("progress-label").textContent = `第 ${current + 1} 問 / 全 ${quiz.length} 問`;
    $("progress-bar").style.width = ((current) / quiz.length * 100) + "%";
    $("q-cat").textContent = q.cat;
    $("q-text").textContent = q.q;
    $("feedback").hidden = true;
    $("btn-next").hidden = true;
    $("choices").innerHTML = q.choices.map((c, i) =>
      `<button class="choice" data-i="${i}"><span class="key">${i + 1}</span>${c}</button>`).join("");
    document.querySelectorAll(".choice").forEach((b) =>
      b.addEventListener("click", () => choose(Number(b.dataset.i))));
  }

  function choose(i) {
    if (locked) return;
    locked = true;
    answers[current] = i;
    const q = quiz[current];
    const ok = i === q.answer;
    document.querySelectorAll(".choice").forEach((b) => {
      const bi = Number(b.dataset.i);
      b.disabled = true;
      if (bi === q.answer) b.classList.add("correct");
      else if (bi === i) b.classList.add("wrong");
    });
    $("feedback").hidden = false;
    $("feedback").className = "feedback " + (ok ? "ok" : "ng");
    $("feedback").innerHTML = `<strong>${ok ? "⭕ 正解！" : "❌ 不正解"}</strong><p>${q.exp}</p>`;
    $("btn-next").hidden = false;
    $("btn-next").textContent = current + 1 === quiz.length ? "結果を見る" : "次の問題へ →";
    $("btn-next").focus();
  }

  function finish() {
    clearInterval(timer);
    const r = grade(quiz, answers);
    // 間違えた問題を復習リストへ、正解した問題はリストから外す
    const wrongSet = new Set(loadWrong());
    quiz.forEach((q, i) => { if (answers[i] === q.answer) wrongSet.delete(q.id); else wrongSet.add(q.id); });
    saveWrong([...wrongSet]);
    try {
      const best = JSON.parse(localStorage.getItem(LS_BEST));
      if (!best || r.rate > best.rate) localStorage.setItem(LS_BEST, JSON.stringify(r));
    } catch {}
    $("score").textContent = `${r.correct} / ${r.total} 問正解（${r.rate}%）`;
    $("score-time").textContent = `かかった時間: ${formatTime(elapsed)}`;
    $("score-msg").textContent = r.rate >= 80 ? "すごい！合格圏内です 🎉" : r.rate >= 60 ? "あと少し！間違えた問題を復習しよう" : "解説を読んで、もう一度挑戦しよう 💪";
    $("cat-stats").innerHTML = categoryStats(quiz, answers).map((s) => {
      const pct = Math.round((s.correct / s.total) * 100);
      return `<div class="stat"><span class="stat-cat">${s.cat}</span><span class="stat-bar"><span style="width:${pct}%"></span></span><span>${s.correct}/${s.total}</span></div>`;
    }).join("");
    show("screen-result");
  }

  $("btn-10").addEventListener("click", () => start(shuffle(QUESTIONS).slice(0, 10)));
  $("btn-all").addEventListener("click", () => start(QUESTIONS));
  $("btn-review").addEventListener("click", () => {
    const ids = new Set(loadWrong());
    start(QUESTIONS.filter((q) => ids.has(q.id)));
  });
  $("btn-next").addEventListener("click", () => {
    if (current + 1 === quiz.length) finish();
    else { current++; renderQuestion(); }
  });
  $("btn-home").addEventListener("click", () => { refreshHome(); show("screen-home"); });
  $("btn-quit").addEventListener("click", () => { clearInterval(timer); refreshHome(); show("screen-home"); });
  document.addEventListener("keydown", (e) => {
    if ($("screen-quiz").hidden) return;
    if (["1", "2", "3", "4"].includes(e.key) && !locked) choose(Number(e.key) - 1);
    else if (e.key === "Enter" && locked && !$("btn-next").hidden) $("btn-next").click();
  });

  refreshHome();
  show("screen-home");
}
