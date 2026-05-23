const STORAGE_KEY = "diet-tracker-v1";
const DASHSCOPE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";
const DEFAULT_MACRO_FACTORS = {
  carbs: 3.0,
  protein: 1.5,
  fat: 0.8,
};

const state = {
  currentMonth: firstDayOfMonth(new Date()),
  selectedDate: toDateKey(new Date()),
  profile: null,
  records: [],
  exercises: [],
  aiApiKey: "",
  editingRecordId: "",
  celebratedMilestoneDates: [],
};

let mealPreviewObjectUrl = "";

const MEAL_LABELS = {
  breakfast: "早餐",
  morningSnack: "早加餐",
  noonSnack: "午加餐",
  lunch: "午餐",
  eveningSnack: "晚加餐",
  dinner: "晚餐",
};

function mealRecordKindLabel(record) {
  if (record.type === "text") return "文字记录";
  return record.textContent && String(record.textContent).trim() ? "图文记录" : "图片记录";
}

const ENCOURAGEMENT_TEXTS = [
  "今天的坚持，会成为明天的底气。",
  "每一餐的克制，都会被身体温柔回报。",
  "你记录的不是热量，是对自己的认真。",
  "慢一点没关系，持续就是了不起。",
  "规律饮食的你，正在悄悄发光。",
  "专注当下这一餐，结果会在未来出现。",
  "把今天过好，就是最好的减脂策略。",
];

const refs = {
  monthTitle: document.querySelector("#monthTitle"),
  encourageText: document.querySelector("#encourageText"),
  calendarGrid: document.querySelector("#calendarGrid"),
  selectedDateTitle: document.querySelector("#selectedDateTitle"),
  trendAdvice: document.querySelector("#trendAdvice"),
  nutritionProgress: document.querySelector("#nutritionProgress"),
  recordsContainer: document.querySelector("#recordsContainer"),
  mealTypeSelect: document.querySelector("#mealTypeSelect"),
  mealTextInput: document.querySelector("#mealTextInput"),
  mealImageInput: document.querySelector("#mealImageInput"),
  mealImagePreviewWrap: document.querySelector("#mealImagePreviewWrap"),
  mealImagePreview: document.querySelector("#mealImagePreview"),
  mealSaveBtn: document.querySelector("#mealSaveBtn"),
  mealDeleteBtn: document.querySelector("#mealDeleteBtn"),
  exerciseNameInput: document.querySelector("#exerciseNameInput"),
  exerciseKcalInput: document.querySelector("#exerciseKcalInput"),
  exerciseSaveBtn: document.querySelector("#exerciseSaveBtn"),
  exerciseList: document.querySelector("#exerciseList"),
  stageReportBtn: document.querySelector("#stageReportBtn"),
  reportOutput: document.querySelector("#reportOutput"),
  profileDialog: document.querySelector("#profileDialog"),
  profileForm: document.querySelector("#profileForm"),
  aiStatus: document.querySelector("#aiStatus"),
  aiDialog: document.querySelector("#aiDialog"),
  aiForm: document.querySelector("#aiForm"),
  reportTypeDialog: document.querySelector("#reportTypeDialog"),
  reportTypeForm: document.querySelector("#reportTypeForm"),
  saveSuccessDialog: document.querySelector("#saveSuccessDialog"),
  saveSuccessStreak: document.querySelector("#saveSuccessStreak"),
  saveSuccessConfirmBtn: document.querySelector("#saveSuccessConfirmBtn"),
};

init();

function init() {
  loadState();
  bindEvents();
  clearMealInputs();
  render();
}

function bindEvents() {
  document.querySelector("#prevMonthBtn").addEventListener("click", () => {
    state.currentMonth = new Date(state.currentMonth.getFullYear(), state.currentMonth.getMonth() - 1, 1);
    renderCalendar();
  });

  document.querySelector("#nextMonthBtn").addEventListener("click", () => {
    state.currentMonth = new Date(state.currentMonth.getFullYear(), state.currentMonth.getMonth() + 1, 1);
    renderCalendar();
  });

  refs.mealSaveBtn.addEventListener("click", onSaveMealRecord);
  refs.mealDeleteBtn.addEventListener("click", clearMealImageSelection);
  refs.mealImageInput.addEventListener("change", refreshMealImagePreview);
  refs.recordsContainer.addEventListener("change", onRecordsContainerFileChange);
  refs.exerciseSaveBtn.addEventListener("click", onSaveExerciseRecord);
  refs.stageReportBtn.addEventListener("click", openReportTypeDialog);
  refs.reportTypeForm.addEventListener("submit", onSubmitReportType);

  document.querySelector("#profileBtn").addEventListener("click", openProfileDialog);
  document.querySelector("#cancelProfileBtn").addEventListener("click", () => refs.profileDialog.close());
  refs.profileForm.addEventListener("submit", onSaveProfile);
  refs.profileForm.addEventListener("input", onProfileFormDerivedInput);
  refs.profileForm.addEventListener("change", onProfileFormDerivedInput);

  document.querySelector("#aiConfigBtn").addEventListener("click", openAiDialog);
  document.querySelector("#cancelAiBtn").addEventListener("click", () => refs.aiDialog.close());
  document.querySelector("#clearAiKeyBtn").addEventListener("click", onClearAiKey);
  refs.aiForm.addEventListener("submit", onSaveAiConfig);
  document.querySelector("#cancelReportTypeBtn").addEventListener("click", () => refs.reportTypeDialog.close());
  refs.saveSuccessConfirmBtn.addEventListener("click", () => refs.saveSuccessDialog.close());
  window.addEventListener("pageshow", () => {
    clearMealInputs();
  });
}

function render() {
  renderCalendar();
  renderDailyPanel();
  renderEncouragement();
  refs.aiStatus.textContent = state.aiApiKey
    ? "AI 状态：已配置通义 API，优先使用在线估算。"
    : "AI 状态：未配置，使用本地估算。";
}

function renderEncouragement() {
  const [year, month, day] = state.selectedDate.split("-").map((value) => Number(value));
  const seed = year * 10000 + month * 100 + day;
  const index = Math.abs(seed) % ENCOURAGEMENT_TEXTS.length;
  refs.encourageText.textContent = ENCOURAGEMENT_TEXTS[index];
}

function renderCalendar() {
  refs.monthTitle.textContent = `${state.currentMonth.getFullYear()}年${state.currentMonth.getMonth() + 1}月`;
  refs.calendarGrid.innerHTML = "";

  const year = state.currentMonth.getFullYear();
  const month = state.currentMonth.getMonth();
  const firstWeekday = normalizeWeekday(new Date(year, month, 1).getDay());
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  for (let index = 0; index < totalCells; index += 1) {
    if (index < firstWeekday || index >= firstWeekday + daysInMonth) {
      refs.calendarGrid.appendChild(createEmptyCell());
      continue;
    }

    const day = index - firstWeekday + 1;
    const date = new Date(year, month, day);
    const dateKey = toDateKey(date);
    const { totalKcal, statusClass } = getDailyStatus(dateKey);
    const isSelected = dateKey === state.selectedDate;

    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = `day-cell ${statusClass}${isSelected ? " selected" : ""}`;
    cell.innerHTML = `<div class="day-label">${day}</div><div class="day-kcal">${totalKcal > 0 ? `${totalKcal} kcal` : ""}</div>`;
    cell.addEventListener("click", () => {
      state.selectedDate = dateKey;
      render();
    });
    refs.calendarGrid.appendChild(cell);
  }
}

function createEmptyCell() {
  const cell = document.createElement("div");
  cell.className = "day-cell empty";
  return cell;
}

function renderDailyPanel() {
  refs.selectedDateTitle.textContent = state.selectedDate;
  renderTrendAdviceBadge();
  const dayRecords = getRecordsByDate(state.selectedDate);
  const dayExercises = getExercisesByDate(state.selectedDate);
  const totalKcal = sumCalories(dayRecords);
  const totalMacros = sumMacros(dayRecords);
  const macroTargets = calculateMacroTargets(state.profile);
  const bmr = getEffectiveBmr(state.profile);
  const intakeTarget = bmr == null ? null : Math.round(bmr + sumExerciseCalories(dayExercises));
  refs.nutritionProgress.innerHTML = buildNutritionProgressMarkup({
    totalKcal,
    intakeTarget,
    totalMacros,
    macroTargets,
  });
  const exerciseKcal = sumExerciseCalories(dayExercises);
  refs.exerciseList.textContent =
    dayExercises.length === 0
      ? "今日暂未添加运动。"
      : `今日运动：${dayExercises.map((item) => `${item.name}(${item.kcal}kcal)`).join("、")}。总消耗 ${exerciseKcal} kcal`;

  revokeInlineEditPreviewBlobs(refs.recordsContainer);

  if (dayRecords.length === 0) {
    refs.recordsContainer.innerHTML = `<div class="record-item">今天吃了什么？可上传图片、输入文字，或图文一起填写以提高识别准确度。</div>`;
    return;
  }

  refs.recordsContainer.innerHTML = "";
  dayRecords
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .forEach((record) => {
      const item = document.createElement("article");
      item.className = "record-item";
      const isEditing = state.editingRecordId === record.id;
      const mealText = MEAL_LABELS[record.mealType] || "未分类";
      if (isEditing) {
        item.innerHTML = `
          <div class="record-top">
            <strong>修改记录</strong>
            <button class="ghost-btn inline-edit-kcal-btn" type="button" data-kcal="${record.totalKcal}">
              热量：${record.totalKcal} kcal（点击修改）
            </button>
          </div>
          <label class="inline-edit-label">
            餐次
            <select class="inline-edit-meal">
              ${Object.entries(MEAL_LABELS)
                .map(([key, label]) => `<option value="${key}" ${record.mealType === key ? "selected" : ""}>${label}</option>`)
                .join("")}
            </select>
          </label>
          <label class="inline-edit-label">
            文字说明（可与图片同时使用）
            <div class="meal-text-image-slot">
              <textarea class="inline-edit-text meal-text-input" rows="2" placeholder="补充或修正描述，例如：实为全麦面包、酱汁很少">${escapeHtml(
                record.textContent || ""
              )}</textarea>
              <div class="meal-text-inbox-thumb inline-edit-inbox-thumb" hidden>
                <img class="inline-edit-preview-thumb" alt="" />
              </div>
            </div>
          </label>
          <div class="upload-row">
            <label class="file-label">上传图片<input class="inline-edit-image" type="file" accept="image/*" /></label>
          </div>
          ${record.contentUrl ? `<img class="record-thumb" src="${record.contentUrl}" alt="food" />` : ""}
          <div class="record-actions">
            <button class="primary-btn inline-save-btn" type="button">保存修改</button>
            <button class="ghost-btn inline-cancel-btn" type="button">取消</button>
            <button class="danger-btn inline-delete-btn" type="button">删除</button>
          </div>
        `;
        item.querySelector(".inline-edit-kcal-btn").addEventListener("click", () => onEditInlineKcal(item));
        item.querySelector(".inline-save-btn").addEventListener("click", () => onSaveInlineEditRecord(record.id, item));
        item.querySelector(".inline-cancel-btn").addEventListener("click", cancelEditMealRecord);
        item.querySelector(".inline-delete-btn").addEventListener("click", () => onDeleteRecord(record.id));
      } else {
        item.innerHTML = `
          <div class="record-top">
            <strong>${mealText} · ${mealRecordKindLabel(record)}</strong>
            <span>${record.totalKcal} kcal</span>
          </div>
          <div>${record.textContent ? escapeHtml(record.textContent) : "图片已上传"}</div>
          <small>识别结果：${record.items
            .map((food) => `${food.name}(${food.kcal}kcal)`)
            .join("、")}</small>
          ${record.contentUrl ? `<img class="record-thumb" src="${record.contentUrl}" alt="food" />` : ""}
          <div class="record-actions">
            <button class="ghost-btn edit-record-btn" data-id="${record.id}" type="button">修改</button>
            <button class="danger-btn" data-id="${record.id}" type="button">删除</button>
          </div>
        `;
        item.querySelector(".edit-record-btn").addEventListener("click", () => onStartEditRecord(record.id));
        item.querySelector(".danger-btn").addEventListener("click", () => onDeleteRecord(record.id));
      }
      refs.recordsContainer.appendChild(item);
    });
}

function renderTrendAdviceBadge() {
  if (!refs.trendAdvice) return;
  const advice = getRecentTrendAdvice(state.selectedDate);
  if (!advice) {
    refs.trendAdvice.hidden = true;
    refs.trendAdvice.textContent = "";
    return;
  }
  refs.trendAdvice.hidden = false;
  refs.trendAdvice.textContent = advice;
}

function getRecentTrendAdvice(endDateKey) {
  const macroTargets = calculateMacroTargets(state.profile);
  const bmr = getEffectiveBmr(state.profile);
  if (!macroTargets || bmr == null) return "继续记录满 3 天，即可解锁趋势建议。";

  const recentDays = [];
  let cursor = parseDateKey(endDateKey);
  for (let i = 0; i < 3; i += 1) {
    const dateKey = toDateKey(cursor);
    const records = getRecordsByDate(dateKey);
    if (records.length === 0) return "再坚持记录几天，系统会给你更精准的趋势建议。";
    const macros = sumMacros(records);
    const intake = sumCalories(records);
    const exercise = sumExerciseCalories(getExercisesByDate(dateKey));
    const limit = bmr + exercise;
    recentDays.push({ carbs: macros.carbs, fat: macros.fat, intake, limit });
    cursor = addDays(cursor, -1);
  }

  const carbsHighThreeDays = recentDays.every((day) => day.carbs > macroTargets.carbs);
  const fatHighThreeDays = recentDays.every((day) => day.fat > macroTargets.fat);

  if (carbsHighThreeDays && fatHighThreeDays) {
    return "最近碳水和脂肪都偏高，晚餐减少主食并少油烹饪。";
  }
  if (carbsHighThreeDays) {
    return "最近碳水偏高，可以试试晚上少吃主食。";
  }
  if (fatHighThreeDays) {
    return "最近脂肪偏高，优先蒸煮烤，减少油炸和重油炒。";
  }

  const carbsStableThreeDays = recentDays.every((day) => day.carbs <= macroTargets.carbs);
  const fatStableThreeDays = recentDays.every((day) => day.fat <= macroTargets.fat);
  const deficitStableThreeDays = recentDays.every((day) => day.intake <= day.limit);
  if (carbsStableThreeDays && fatStableThreeDays && deficitStableThreeDays) {
    return "最近 3 天饮食控制很稳，继续保持这个节奏。";
  }
  if (carbsStableThreeDays && fatStableThreeDays) {
    return "最近三天宏量营养控制不错，继续保持。";
  }
  if (deficitStableThreeDays) {
    return "最近三天都保持了热量缺口，做得很好。";
  }
  return "";
}

async function onSaveMealRecord() {
  const mealType = refs.mealTypeSelect.value;
  const allowMultiple = mealType === "morningSnack" || mealType === "noonSnack" || mealType === "eveningSnack";
  const hadRecordsToday = getRecordsByDate(state.selectedDate).length > 0;
  const text = refs.mealTextInput.value.trim();
  const imageFile = refs.mealImageInput.files && refs.mealImageInput.files[0] ? refs.mealImageInput.files[0] : null;
  const chosenFile = imageFile;

  if (!text && !chosenFile) {
    alert("请填写文字或选择一张图片。");
    return;
  }

  let record;
  if (chosenFile) {
    const contentUrl = await readFileAsDataUrl(chosenFile);
    const estimation = await estimateCalories({
      type: "image",
      fileName: chosenFile.name,
      imageDataUrl: contentUrl,
      text,
    });
    record = {
      id: crypto.randomUUID(),
      date: state.selectedDate,
      mealType,
      type: "image",
      contentUrl,
      textContent: text,
      items: estimation.items,
      totalKcal: estimation.totalKcal,
      totalCarbs: estimation.totalCarbs,
      totalProtein: estimation.totalProtein,
      totalFat: estimation.totalFat,
      createdAt: new Date().toISOString(),
    };
  } else {
    const estimation = await estimateCalories({ type: "text", text });
    record = {
      id: crypto.randomUUID(),
      date: state.selectedDate,
      mealType,
      type: "text",
      contentUrl: "",
      textContent: text,
      items: estimation.items,
      totalKcal: estimation.totalKcal,
      totalCarbs: estimation.totalCarbs,
      totalProtein: estimation.totalProtein,
      totalFat: estimation.totalFat,
      createdAt: new Date().toISOString(),
    };
  }

  if (!allowMultiple) {
    state.records = state.records.filter(
      (item) => !(item.date === state.selectedDate && item.mealType === mealType && item.id !== record.id)
    );
  }
  state.records.push(record);
  clearMealInputs();
  const checkinStreak = getConsecutiveCheckinDays(state.selectedDate);
  const shouldCelebrate =
    !hadRecordsToday &&
    checkinStreak >= 7 &&
    checkinStreak % 7 === 0 &&
    !state.celebratedMilestoneDates.includes(state.selectedDate);
  if (shouldCelebrate) {
    state.celebratedMilestoneDates.push(state.selectedDate);
  }
  persist();
  render();
  openSaveSuccessDialog(checkinStreak);
  if (shouldCelebrate) {
    launchFireworksCelebration(checkinStreak);
  }
}

function openSaveSuccessDialog(streakDays) {
  refs.saveSuccessStreak.textContent = `已连续记录 ${streakDays} 天`;
  refs.saveSuccessDialog.showModal();
}

function onDeleteRecord(recordId) {
  if (state.editingRecordId === recordId) {
    cancelEditMealRecord();
  }
  state.records = state.records.filter((item) => item.id !== recordId);
  persist();
  render();
}

function onStartEditRecord(recordId) {
  state.editingRecordId = recordId;
  renderDailyPanel();
}

function cancelEditMealRecord() {
  state.editingRecordId = "";
  renderDailyPanel();
}

function clearPreviewLoadHandlers(img) {
  if (!img) return;
  img.onload = null;
  img.onerror = null;
}

function revokeMealPreviewBlobUrl() {
  if (mealPreviewObjectUrl) {
    URL.revokeObjectURL(mealPreviewObjectUrl);
    mealPreviewObjectUrl = "";
  }
}

function revokeInlineEditPreviewBlobs(container) {
  container.querySelectorAll("img.inline-edit-preview-thumb").forEach((img) => {
    clearPreviewLoadHandlers(img);
    if (img.src && img.src.startsWith("blob:")) URL.revokeObjectURL(img.src);
    img.removeAttribute("src");
  });
}

function refreshMealImagePreview() {
  revokeMealPreviewBlobUrl();
  clearPreviewLoadHandlers(refs.mealImagePreview);
  const slot = refs.mealTextInput.closest(".meal-text-image-slot");
  const imageFile = refs.mealImageInput.files && refs.mealImageInput.files[0] ? refs.mealImageInput.files[0] : null;
  const chosenFile = imageFile;
  if (!chosenFile) {
    refs.mealImagePreview.removeAttribute("src");
    refs.mealImagePreviewWrap.hidden = true;
    if (slot) slot.classList.remove("has-thumb");
    return;
  }
  mealPreviewObjectUrl = URL.createObjectURL(chosenFile);
  refs.mealImagePreview.src = mealPreviewObjectUrl;
  refs.mealImagePreviewWrap.hidden = false;
  if (slot) slot.classList.add("has-thumb");
}

function clearMealImageSelection() {
  refs.mealImageInput.value = "";
  refreshMealImagePreview();
}

function onRecordsContainerFileChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  if (!target.classList.contains("inline-edit-image")) return;
  const row = target.closest(".record-item");
  if (!row) return;
  refreshInlineEditImagePreview(row);
}

function refreshInlineEditImagePreview(recordRow) {
  const wrap = recordRow.querySelector(".inline-edit-inbox-thumb");
  const img = recordRow.querySelector(".inline-edit-preview-thumb");
  const slot = recordRow.querySelector(".meal-text-image-slot");
  if (!wrap || !img) return;
  clearPreviewLoadHandlers(img);
  if (img.src && img.src.startsWith("blob:")) URL.revokeObjectURL(img.src);
  img.removeAttribute("src");
  const imageFileInput = recordRow.querySelector(".inline-edit-image");
  const imageFile = imageFileInput?.files?.[0] || null;
  const chosenFile = imageFile;
  if (!chosenFile) {
    wrap.hidden = true;
    if (slot) slot.classList.remove("has-thumb");
    return;
  }
  img.src = URL.createObjectURL(chosenFile);
  wrap.hidden = false;
  if (slot) slot.classList.add("has-thumb");
}

function clearMealInputs() {
  refs.mealTextInput.value = "";
  refs.mealImageInput.value = "";
  clearPreviewLoadHandlers(refs.mealImagePreview);
  revokeMealPreviewBlobUrl();
  refs.mealImagePreview.removeAttribute("src");
  refs.mealImagePreviewWrap.hidden = true;
  const slot = refs.mealTextInput.closest(".meal-text-image-slot");
  if (slot) slot.classList.remove("has-thumb");
}

function onEditInlineKcal(recordElement) {
  const button = recordElement.querySelector(".inline-edit-kcal-btn");
  if (!button) return;
  const currentKcal = Number(button.dataset.kcal || 0);
  const input = window.prompt("请输入修正后的总热量(kcal)：", String(currentKcal));
  if (input == null) return;
  const nextKcal = Math.round(Number(input));
  if (!Number.isFinite(nextKcal) || nextKcal < 0) {
    alert("请输入大于等于 0 的热量数值。");
    return;
  }
  button.dataset.kcal = String(nextKcal);
  button.dataset.manualKcal = "true";
  button.textContent = `热量：${nextKcal} kcal（点击修改）`;
}

async function onSaveInlineEditRecord(recordId, recordElement) {
  const record = state.records.find((item) => item.id === recordId);
  if (!record) return;

  const mealType = recordElement.querySelector(".inline-edit-meal").value;
  const text = recordElement.querySelector(".inline-edit-text").value.trim();
  const imageFileInput = recordElement.querySelector(".inline-edit-image");
  const imageFile = imageFileInput.files && imageFileInput.files[0] ? imageFileInput.files[0] : null;
  const chosenFile = imageFile;
  const manualKcalButton = recordElement.querySelector(".inline-edit-kcal-btn");
  const manualKcal = Number(manualKcalButton?.dataset.kcal ?? record.totalKcal);
  const usedManualKcal = manualKcalButton?.dataset.manualKcal === "true";

  const existingImageUrl = record.type !== "text" && record.contentUrl ? record.contentUrl : "";
  const prevText = (record.textContent || "").trim();
  const textChanged = text !== prevText;

  if (!text && !chosenFile && !existingImageUrl) {
    alert("请填写文字说明或保留/上传图片。");
    return;
  }

  let updatedRecord = { ...record, mealType, date: state.selectedDate };
  if (chosenFile) {
    const contentUrl = await readFileAsDataUrl(chosenFile);
    const estimation = await estimateCalories({
      type: "image",
      fileName: chosenFile.name,
      imageDataUrl: contentUrl,
      text,
    });
    updatedRecord = {
      ...updatedRecord,
      type: "image",
      contentUrl,
      textContent: text,
      items: estimation.items,
      totalKcal: estimation.totalKcal,
      totalCarbs: estimation.totalCarbs,
      totalProtein: estimation.totalProtein,
      totalFat: estimation.totalFat,
    };
  } else if (existingImageUrl) {
    if (!textChanged) {
      updatedRecord = { ...record, mealType, date: state.selectedDate };
    } else {
      const estimation = await estimateCalories({
        type: "image",
        fileName: "meal-photo.jpg",
        imageDataUrl: existingImageUrl,
        text,
      });
      updatedRecord = {
        ...updatedRecord,
        type: "image",
        contentUrl: existingImageUrl,
        textContent: text,
        items: estimation.items,
        totalKcal: estimation.totalKcal,
        totalCarbs: estimation.totalCarbs,
        totalProtein: estimation.totalProtein,
        totalFat: estimation.totalFat,
      };
    }
  } else if (text) {
    const estimation = await estimateCalories({ type: "text", text });
    updatedRecord = {
      ...updatedRecord,
      type: "text",
      contentUrl: "",
      textContent: text,
      items: estimation.items,
      totalKcal: estimation.totalKcal,
      totalCarbs: estimation.totalCarbs,
      totalProtein: estimation.totalProtein,
      totalFat: estimation.totalFat,
    };
  }
  if (usedManualKcal && Number.isFinite(manualKcal) && manualKcal >= 0) {
    updatedRecord.totalKcal = Math.round(manualKcal);
  }

  const allowMultiple = mealType === "morningSnack" || mealType === "noonSnack" || mealType === "eveningSnack";
  if (!allowMultiple) {
    state.records = state.records.filter(
      (item) => !(item.date === state.selectedDate && item.mealType === mealType && item.id !== updatedRecord.id)
    );
  }
  state.records = state.records.map((item) => (item.id === updatedRecord.id ? updatedRecord : item));
  state.editingRecordId = "";
  persist();
  render();
}

function onSaveExerciseRecord() {
  const name = refs.exerciseNameInput.value.trim();
  const kcal = Number(refs.exerciseKcalInput.value);
  if (!name) {
    alert("请输入运动项目名称。");
    return;
  }
  if (!Number.isFinite(kcal) || kcal <= 0) {
    alert("请输入有效的运动消耗热量。");
    return;
  }
  state.exercises.push({
    id: crypto.randomUUID(),
    date: state.selectedDate,
    name,
    kcal: Math.round(kcal),
    createdAt: new Date().toISOString(),
  });
  refs.exerciseNameInput.value = "";
  refs.exerciseKcalInput.value = "";
  persist();
  render();
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

function openProfileDialog() {
  const form = refs.profileForm;
  form.heightCm.value = state.profile?.heightCm ?? "";
  form.weightKg.value = state.profile?.weightKg ?? "";
  form.age.value = state.profile?.age ?? "";
  form.sex.value = state.profile?.sex ?? "male";
  form.carbFactor.value = state.profile?.carbFactor ?? DEFAULT_MACRO_FACTORS.carbs;
  form.proteinFactor.value = state.profile?.proteinFactor ?? DEFAULT_MACRO_FACTORS.protein;
  form.fatFactor.value = state.profile?.fatFactor ?? DEFAULT_MACRO_FACTORS.fat;
  const savedBmr = state.profile?.bmrKcal;
  if (Number.isFinite(Number(savedBmr)) && Number(savedBmr) > 0) {
    form.bmrKcal.value = String(Math.round(Number(savedBmr)));
  } else {
    applyFormulaBmrToProfileForm();
  }
  refs.profileDialog.showModal();
}

function profileBodyFromForm(form) {
  return {
    heightCm: Number(form.heightCm.value),
    weightKg: Number(form.weightKg.value),
    age: Number(form.age.value),
    sex: form.sex.value,
  };
}

function applyFormulaBmrToProfileForm() {
  const form = refs.profileForm;
  const bmr = calculateBmr(profileBodyFromForm(form));
  if (bmr != null) form.bmrKcal.value = String(Math.round(bmr));
}

function onProfileFormDerivedInput(event) {
  const name = event.target.getAttribute("name");
  if (name === "heightCm" || name === "weightKg" || name === "age" || name === "sex") {
    applyFormulaBmrToProfileForm();
  }
}

function onSaveProfile(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const body = profileBodyFromForm(form);
  const formulaBmr = calculateBmr(body);
  const rawBmr = Number(form.bmrKcal.value);
  const bmrKcal =
    Number.isFinite(rawBmr) && rawBmr > 0 ? Math.round(rawBmr) : formulaBmr != null ? Math.round(formulaBmr) : 0;
  state.profile = {
    heightCm: Number(form.heightCm.value),
    weightKg: Number(form.weightKg.value),
    age: Number(form.age.value),
    sex: form.sex.value,
    bmrKcal,
    carbFactor: Number(form.carbFactor.value),
    proteinFactor: Number(form.proteinFactor.value),
    fatFactor: Number(form.fatFactor.value),
  };
  refs.profileDialog.close();
  persist();
  render();
}

function openAiDialog() {
  refs.aiForm.apiKey.value = state.aiApiKey || "";
  refs.aiDialog.showModal();
}

function onSaveAiConfig(event) {
  event.preventDefault();
  state.aiApiKey = refs.aiForm.apiKey.value.trim();
  refs.aiDialog.close();
  persist();
  render();
}

function onClearAiKey() {
  state.aiApiKey = "";
  refs.aiForm.apiKey.value = "";
  refs.aiDialog.close();
  persist();
  render();
}

function openReportTypeDialog() {
  refs.reportTypeForm.reportType.value = "daily";
  refs.reportTypeDialog.showModal();
}

function onSubmitReportType(event) {
  event.preventDefault();
  const reportType = refs.reportTypeForm.reportType.value;
  refs.reportTypeDialog.close();
  if (reportType === "daily") {
    generateDailyReport();
    return;
  }
  if (reportType === "weekly") {
    generateWeeklyReport();
    return;
  }
  generateMonthlyReport();
}

function generateDailyReport() {
  if (!isProfileComplete(state.profile)) {
    showReportText("请先在个人参数中完善信息，才能生成日报。");
    return;
  }
  const selected = parseDateKey(state.selectedDate);
  const analysis = analyzeRange(selected, selected);
  showReportText(formatStructuredReport(`日报 ${state.selectedDate}`, analysis));
}

function generateWeeklyReport() {
  if (!isProfileComplete(state.profile)) {
    showReportText("请先在个人参数中完善信息，才能生成周报。");
    return;
  }
  const selected = parseDateKey(state.selectedDate);
  const weekStart = startOfWeek(selected);
  const weekEnd = addDays(weekStart, 6);
  const analysis = analyzeRange(weekStart, weekEnd);
  showReportText(formatStructuredReport(`周报 ${toDateKey(weekStart)} 至 ${toDateKey(weekEnd)}`, analysis));
}

function generateMonthlyReport() {
  if (!isProfileComplete(state.profile)) {
    showReportText("请先在个人参数中完善信息，才能生成月报。");
    return;
  }
  const selected = parseDateKey(state.selectedDate);
  const monthStart = new Date(selected.getFullYear(), selected.getMonth(), 1);
  const monthEnd = new Date(selected.getFullYear(), selected.getMonth() + 1, 0);
  const analysis = analyzeRange(monthStart, monthEnd);
  showReportText(formatStructuredReport(`${selected.getFullYear()}年${selected.getMonth() + 1}月月报`, analysis));
}

function showReportText(text) {
  if (refs.reportOutput) {
    refs.reportOutput.textContent = text;
    return;
  }
  alert(text);
}

function analyzeRange(startDate, endDate) {
  const bmr = getEffectiveBmr(state.profile);
  const bmrRounded = Math.round(bmr);
  const days = [];
  let cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  while (cursor <= endDate) {
    const dateKey = toDateKey(cursor);
    const records = getRecordsByDate(dateKey);
    const exercises = getExercisesByDate(dateKey);
    const intake = sumCalories(records);
    const exercise = sumExerciseCalories(exercises);
    const limit = bmr + exercise;
    const deficit = limit - intake;
    days.push({ dateKey, records, intake, exercise, limit, deficit });
    cursor = addDays(cursor, 1);
  }

  const withRecords = days.filter((day) => day.records.length > 0);
  const targetDays = withRecords.length > 0 ? withRecords : days;
  const totalIntake = targetDays.reduce((sum, day) => sum + day.intake, 0);
  const avgIntake = Math.round(totalIntake / Math.max(1, targetDays.length));
  const avgExercise = Math.round(targetDays.reduce((sum, day) => sum + day.exercise, 0) / Math.max(1, targetDays.length));
  const avgTarget = Math.round(
    targetDays.reduce((sum, day) => sum + day.limit, 0) / Math.max(1, targetDays.length)
  );
  const avgDeficit = Math.round(targetDays.reduce((sum, day) => sum + day.deficit, 0) / Math.max(1, targetDays.length));
  const deficitDays = withRecords.filter((day) => day.deficit >= 0).length;
  const estimatedWeightChangeKg = Number((avgDeficit * targetDays.length / 7700).toFixed(2));

  let highestFatEntry = null;
  targetDays.forEach((day) => {
    day.records.forEach((record) => {
      const fat = Number(record.totalFat || 0);
      if (!highestFatEntry || fat > highestFatEntry.fat) {
        highestFatEntry = { dateKey: day.dateKey, mealType: MEAL_LABELS[record.mealType] || "未分类", fat };
      }
    });
  });

  const coverageRatio = targetDays.length === 0 ? 0 : withRecords.length / targetDays.length;
  const highlight =
    avgDeficit >= 0
      ? coverageRatio >= 0.8
        ? "执行较稳定，饮食记录连续性较好。"
        : "已进入减脂节奏，继续提升记录完整度会更好。"
      : coverageRatio >= 0.8
      ? "记录习惯较好，已具备优化饮食结构的基础。"
      : "已开始持续记录，这是后续优化的关键起点。";
  const improvement = highestFatEntry
    ? `${highestFatEntry.dateKey} 的${highestFatEntry.mealType}脂肪约 ${highestFatEntry.fat}g，偏高。`
    : "当前区间饮食记录偏少，暂无法识别明确的高脂餐次。";
  const adviceParts = [];
  if (avgDeficit < 0) adviceParts.push("建议把晚餐主食减半，并优先瘦肉与蔬菜搭配。");
  if (avgExercise < 180) adviceParts.push("建议本周增加 1 次 30-40 分钟中等强度有氧。");
  if (highestFatEntry && highestFatEntry.fat >= 35) adviceParts.push("建议高脂餐次改用蒸/煮/烤替代油炸和重油炒。");
  if (adviceParts.length === 0) adviceParts.push("继续保持当前节奏，优先稳定执行。");

  return {
    bmrRounded,
    daysCount: targetDays.length,
    withRecordsCount: withRecords.length,
    avgIntake,
    avgTarget,
    avgDeficit,
    avgExercise,
    deficitDays,
    estimatedWeightChangeKg,
    highlight,
    improvement,
    advice: adviceParts.join(" "),
  };
}

function formatStructuredReport(title, analysis) {
  const trend =
    analysis.estimatedWeightChangeKg > 0
      ? `预计体重变化约 -${analysis.estimatedWeightChangeKg} kg`
      : analysis.estimatedWeightChangeKg < 0
      ? `预计体重变化约 +${Math.abs(analysis.estimatedWeightChangeKg)} kg`
      : "预计体重变化接近 0 kg";
  const dataCoverage =
    analysis.withRecordsCount < analysis.daysCount
      ? `（其中有记录天数 ${analysis.withRecordsCount}/${analysis.daysCount}）`
      : "";
  return [
    `【${title}】`,
    "",
    `总结：平均摄入 ${analysis.avgIntake} kcal，目标 ${analysis.avgTarget} kcal，平均缺口 ${analysis.avgDeficit} kcal，${trend}。${dataCoverage}`,
    `亮点：${analysis.highlight}`,
    `改进点：${analysis.improvement}`,
    `具体建议：${analysis.advice}`,
    "",
    `补充：基础代谢（BMR）约 ${analysis.bmrRounded} kcal；达成热量缺口天数 ${analysis.deficitDays} 天。`,
  ].join("\n");
}

function countDeficitDaysInRange(startDate, endDate) {
  let count = 0;
  let cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  while (cursor <= endDate) {
    const dateKey = toDateKey(cursor);
    const records = getRecordsByDate(dateKey);
    const exercises = getExercisesByDate(dateKey);
    const totalKcal = sumCalories(records);
    const exerciseKcal = sumExerciseCalories(exercises);
    const bmr = getEffectiveBmr(state.profile);
    const intakeLimit = bmr == null ? null : bmr + exerciseKcal;
    if (records.length > 0 && intakeLimit != null && intakeLimit - totalKcal >= 0) count += 1;
    cursor = addDays(cursor, 1);
  }
  return count;
}

function getDailyStatus(dateKey) {
  const dayRecords = getRecordsByDate(dateKey);
  const dayExercises = getExercisesByDate(dateKey);
  const totalKcal = sumCalories(dayRecords);
  if (dayRecords.length === 0 || !isProfileComplete(state.profile)) {
    return { totalKcal, statusClass: "" };
  }
  const bmr = getEffectiveBmr(state.profile);
  const intakeLimit = bmr + sumExerciseCalories(dayExercises);
  return { totalKcal, statusClass: intakeLimit - totalKcal >= 0 ? "success" : "warning" };
}

function getRecordsByDate(dateKey) {
  return state.records.filter((record) => record.date === dateKey);
}

function getExercisesByDate(dateKey) {
  return state.exercises.filter((item) => item.date === dateKey);
}

function sumCalories(records) {
  return records.reduce((sum, item) => sum + (item.totalKcal || 0), 0);
}

function sumExerciseCalories(exercises) {
  return exercises.reduce((sum, item) => sum + Number(item.kcal || 0), 0);
}

function sumMacros(records) {
  return records.reduce(
    (sum, item) => {
      const itemCarbs =
        item.totalCarbs != null ? Number(item.totalCarbs) : (item.items || []).reduce((s, f) => s + Number(f.carbs || 0), 0);
      const itemProtein =
        item.totalProtein != null
          ? Number(item.totalProtein)
          : (item.items || []).reduce((s, f) => s + Number(f.protein || 0), 0);
      const itemFat = item.totalFat != null ? Number(item.totalFat) : (item.items || []).reduce((s, f) => s + Number(f.fat || 0), 0);
      sum.carbs += itemCarbs;
      sum.protein += itemProtein;
      sum.fat += itemFat;
      return sum;
    },
    { carbs: 0, protein: 0, fat: 0 }
  );
}

function calculateMacroTargets(profile) {
  if (!isProfileComplete(profile)) return null;
  const weight = Number(profile.weightKg);
  const carbFactor = Number(profile.carbFactor || DEFAULT_MACRO_FACTORS.carbs);
  const proteinFactor = Number(profile.proteinFactor || DEFAULT_MACRO_FACTORS.protein);
  const fatFactor = Number(profile.fatFactor || DEFAULT_MACRO_FACTORS.fat);
  return {
    carbs: Math.round(weight * carbFactor),
    protein: Math.round(weight * proteinFactor),
    fat: Math.round(weight * fatFactor),
  };
}

function buildNutritionProgressMarkup({ totalKcal, intakeTarget, totalMacros, macroTargets }) {
  const buildRow = (row, className = "nutrition-row") => {
    const current = Math.max(0, Math.round(Number(row.current || 0)));
    const target = row.target == null ? null : Math.max(0, Math.round(Number(row.target || 0)));
    const ratio = target && target > 0 ? current / target : 0;
    const percent = Math.min(100, Math.round(ratio * 100));
    const valueText = target == null ? `${current}${row.unit}` : `${current}/${target}${row.unit}`;
    return `
      <div class="${className}">
        <div class="nutrition-row-top">
          <span>${row.label}</span>
          <span>${valueText}</span>
        </div>
        <div class="nutrition-bar-track">
          <div class="nutrition-bar-fill" style="width: ${percent}%"></div>
        </div>
      </div>
    `;
  };

  const intakeRow = buildRow({ label: "总摄入", unit: "kcal", current: totalKcal, target: intakeTarget });
  const macroRows = [
    { label: "碳水", unit: "g", current: totalMacros.carbs, target: macroTargets?.carbs ?? null },
    { label: "蛋白质", unit: "g", current: totalMacros.protein, target: macroTargets?.protein ?? null },
    { label: "脂肪", unit: "g", current: totalMacros.fat, target: macroTargets?.fat ?? null },
  ]
    .map((row) => buildRow(row, "nutrition-row nutrition-row-macro"))
    .join("");

  return `${intakeRow}<div class="nutrition-macros-inline">${macroRows}</div>`;
}

function calculateBmr(profile) {
  if (!isProfileComplete(profile)) return null;
  const base = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * profile.age;
  return profile.sex === "female" ? base - 161 : base + 5;
}

function getEffectiveBmr(profile) {
  if (!isProfileComplete(profile)) return null;
  const k = Number(profile.bmrKcal);
  if (Number.isFinite(k) && k > 0) return k;
  return calculateBmr(profile);
}

function isProfileComplete(profile) {
  if (!profile) return false;
  return Boolean(profile.heightCm && profile.weightKg && profile.age && profile.sex);
}

async function estimateCalories(input) {
  if (state.aiApiKey) {
    try {
      return await estimateByTongyi(input);
    } catch (error) {
      console.error("Tongyi API failed, fallback to local estimate.", error);
    }
  }

  if (input.type === "text") return estimateFromText(input.text);
  const hint = typeof input.text === "string" ? input.text.trim() : "";
  if (hint) return estimateFromText(hint);
  return estimateFromImageLocal();
}

async function estimateByTongyi(input) {
  const response = await fetch(DASHSCOPE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${state.aiApiKey}`,
    },
    body: JSON.stringify(buildTongyiPayload(input)),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`HTTP ${response.status}: ${text}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  const rawText = extractAssistantText(content);
  const parsed = parseEstimationJson(rawText);
  return normalizeEstimation(parsed);
}

function buildTongyiPayload(input) {
  const commonInstruction =
    "你是营养分析助手。请根据用户输入估算热量和三大营养素，并仅返回 JSON。格式必须为：{\"items\":[{\"name\":\"食物名\",\"kcal\":数字,\"carbs\":数字,\"protein\":数字,\"fat\":数字}],\"totalKcal\":数字,\"totalCarbs\":数字,\"totalProtein\":数字,\"totalFat\":数字}。所有数字取整数，不要输出 markdown。";

  if (input.type === "text") {
    return {
      model: "qwen-plus",
      temperature: 0.2,
      messages: [
        { role: "system", content: commonInstruction },
        { role: "user", content: `请估算以下饮食文本：${input.text}` },
      ],
    };
  }

  const hint = typeof input.text === "string" ? input.text.trim() : "";
  const visionPrompt = hint
    ? `用户补充说明：${hint}\n请结合图片识别食物并估算热量与三大营养素；若补充说明与画面不一致，以画面为准，并用补充说明纠正容易误判的细节（如主食种类、酱料多少、份量线索）。`
    : "请识别图片中的食物并估算热量。";

  return {
    model: "qwen-vl-max-latest",
    temperature: 0.2,
    messages: [
      { role: "system", content: commonInstruction },
      {
        role: "user",
        content: [
          { type: "text", text: visionPrompt },
          { type: "image_url", image_url: { url: input.imageDataUrl } },
        ],
      },
    ],
  };
}

function extractAssistantText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (typeof item === "string") return item;
        if (item?.type === "text") return item.text || "";
        return "";
      })
      .join("\n");
  }
  return "";
}

function parseEstimationJson(text) {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("No JSON found in model output.");
    return JSON.parse(match[0]);
  }
}

function normalizeEstimation(result) {
  const items = Array.isArray(result?.items)
    ? result.items
        .map((item) => ({
          name: String(item?.name || "未知食物"),
          kcal: Math.max(0, Math.round(Number(item?.kcal || 0))),
          carbs: Math.max(0, Math.round(Number(item?.carbs || 0))),
          protein: Math.max(0, Math.round(Number(item?.protein || 0))),
          fat: Math.max(0, Math.round(Number(item?.fat || 0))),
        }))
        .filter((item) => item.kcal > 0)
    : [];

  const safeItems =
    items.length > 0 ? items : [{ name: "混合餐食（AI估算）", kcal: 450, carbs: 55, protein: 20, fat: 18 }];
  const derivedTotal = safeItems.reduce((sum, item) => sum + item.kcal, 0);
  const derivedCarbs = safeItems.reduce((sum, item) => sum + item.carbs, 0);
  const derivedProtein = safeItems.reduce((sum, item) => sum + item.protein, 0);
  const derivedFat = safeItems.reduce((sum, item) => sum + item.fat, 0);
  const totalKcal = Math.max(0, Math.round(Number(result?.totalKcal || derivedTotal))) || derivedTotal;
  const totalCarbs = Math.max(0, Math.round(Number(result?.totalCarbs || derivedCarbs))) || derivedCarbs;
  const totalProtein = Math.max(0, Math.round(Number(result?.totalProtein || derivedProtein))) || derivedProtein;
  const totalFat = Math.max(0, Math.round(Number(result?.totalFat || derivedFat))) || derivedFat;
  return { items: safeItems, totalKcal, totalCarbs, totalProtein, totalFat };
}

function estimateFromImageLocal() {
  const imageMockItems = [
    { name: "主食", kcal: 260, carbs: 45, protein: 5, fat: 3 },
    { name: "蛋白质", kcal: 220, carbs: 6, protein: 28, fat: 9 },
    { name: "蔬菜", kcal: 80, carbs: 10, protein: 3, fat: 2 },
  ];
  return buildLocalEstimationFromItems(imageMockItems);
}

function estimateFromText(text) {
  const dictionary = [
    { keyword: "米饭", name: "米饭", kcal: 230, carbs: 50, protein: 4, fat: 1 },
    { keyword: "面条", name: "面条", kcal: 280, carbs: 52, protein: 8, fat: 4 },
    { keyword: "鸡蛋", name: "鸡蛋", kcal: 80, carbs: 1, protein: 7, fat: 5 },
    { keyword: "鸡胸", name: "鸡胸肉", kcal: 170, carbs: 0, protein: 31, fat: 4 },
    { keyword: "牛奶", name: "牛奶", kcal: 120, carbs: 12, protein: 6, fat: 4 },
    { keyword: "苹果", name: "苹果", kcal: 95, carbs: 25, protein: 0, fat: 0 },
    { keyword: "香蕉", name: "香蕉", kcal: 105, carbs: 27, protein: 1, fat: 0 },
    { keyword: "燕麦", name: "燕麦", kcal: 180, carbs: 30, protein: 6, fat: 4 },
    { keyword: "炸鸡", name: "炸鸡", kcal: 420, carbs: 18, protein: 28, fat: 26 },
    { keyword: "奶茶", name: "奶茶", kcal: 350, carbs: 55, protein: 4, fat: 12 },
  ];

  const matched = dictionary
    .filter((item) => text.includes(item.keyword))
    .map((item) => ({ name: item.name, kcal: item.kcal, carbs: item.carbs, protein: item.protein, fat: item.fat }));
  const items =
    matched.length > 0 ? matched : [{ name: "混合餐食（AI估算）", kcal: 450, carbs: 55, protein: 20, fat: 18 }];
  return buildLocalEstimationFromItems(items);
}

function buildLocalEstimationFromItems(items) {
  return {
    items,
    totalKcal: items.reduce((sum, item) => sum + item.kcal, 0),
    totalCarbs: items.reduce((sum, item) => sum + item.carbs, 0),
    totalProtein: items.reduce((sum, item) => sum + item.protein, 0),
    totalFat: items.reduce((sum, item) => sum + item.fat, 0),
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    state.profile = parsed.profile || null;
    state.records = Array.isArray(parsed.records) ? parsed.records : [];
    state.exercises = Array.isArray(parsed.exercises) ? parsed.exercises : [];
    state.aiApiKey = typeof parsed.aiApiKey === "string" ? parsed.aiApiKey : "";
    state.celebratedMilestoneDates = Array.isArray(parsed.celebratedMilestoneDates) ? parsed.celebratedMilestoneDates : [];
  } catch (error) {
    console.error("loadState failed", error);
  }
}

function persist() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      profile: state.profile,
      records: state.records,
      exercises: state.exercises,
      aiApiKey: state.aiApiKey,
      celebratedMilestoneDates: state.celebratedMilestoneDates,
    })
  );
}

function getConsecutiveCheckinDays(endDateKey) {
  let streak = 0;
  let cursor = parseDateKey(endDateKey);
  while (true) {
    const dateKey = toDateKey(cursor);
    if (getRecordsByDate(dateKey).length === 0) break;
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function launchFireworksCelebration(streakDays) {
  const overlay = document.createElement("div");
  overlay.className = "celebration-fireworks";
  const text = document.createElement("div");
  text.className = "celebration-text";
  text.textContent = `连续打卡 ${streakDays} 天，太棒了！`;
  overlay.appendChild(text);

  const burstCount = 20;
  for (let i = 0; i < burstCount; i += 1) {
    const particle = document.createElement("span");
    particle.className = "firework-particle";
    particle.style.left = `${20 + Math.random() * 60}%`;
    particle.style.top = `${18 + Math.random() * 40}%`;
    particle.style.setProperty("--dx", `${-90 + Math.random() * 180}px`);
    particle.style.setProperty("--dy", `${-100 + Math.random() * 200}px`);
    particle.style.animationDelay = `${Math.random() * 0.35}s`;
    overlay.appendChild(particle);
  }

  document.body.appendChild(overlay);
  window.setTimeout(() => {
    overlay.remove();
  }, 1800);
}

function firstDayOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function parseDateKey(dateKey) {
  const [y, m, d] = dateKey.split("-").map((value) => Number(value));
  return new Date(y, m - 1, d);
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function startOfWeek(date) {
  const weekday = normalizeWeekday(date.getDay());
  return addDays(date, -weekday);
}

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeWeekday(day) {
  return day === 0 ? 6 : day - 1;
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
