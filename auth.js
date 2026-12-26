(() => {
  "use strict";

  const SUPABASE_URL = "https://kgfgupvzqqlbcblophyz.supabase.co";
  // Publishable key for browser clients. Never place a service_role or secret key here.
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_JLT0q8awwB2RqS7MMhY98A_c_lM0RzV";

  const byId = (id) => document.getElementById(id);
  const screens = ["choice-screen", "phone-screen", "otp-screen", "success-screen"].map(byId);

  const choiceScreen = byId("choice-screen");
  const phoneScreen = byId("phone-screen");
  const otpScreen = byId("otp-screen");
  const successScreen = byId("success-screen");

  const registerChoice = byId("register-choice");
  const loginChoice = byId("login-choice");
  const phoneForm = byId("phone-form");
  const otpForm = byId("otp-form");
  const phoneInput = byId("phone-number");
  const nameInput = byId("display-name");
  const consentInput = byId("privacy-consent");
  const consentRow = byId("consent-row");
  const nameGroup = byId("name-group");
  const phoneError = byId("phone-error");
  const otpError = byId("otp-error");
  const otpInput = byId("otp-code");
  const requestButton = byId("request-code");
  const verifyButton = byId("verify-code");
  const resendButton = byId("resend-code");
  const phoneTitle = byId("phone-title");
  const phoneDescription = byId("phone-description");
  const sentPhone = byId("sent-phone");
  const accountName = byId("account-name");
  const accountPhone = byId("account-phone");
  const successError = byId("success-error");

  let client = null;
  let mode = null;
  let pendingPhone = "";
  let resendTimer = null;
  let resendSeconds = 60;

  function showScreen(screen) {
    screens.forEach((item) => {
      if (item) item.hidden = item !== screen;
    });
  }

  function showMessage(element, message) {
    if (element) element.textContent = message || "";
  }

  function setBusy(button, busy, normalText, busyText) {
    if (!button) return;
    button.disabled = busy;
    const label = button.querySelector("span");
    if (label) label.textContent = busy ? busyText : normalText;
  }

  function stopResendTimer() {
    if (resendTimer !== null) {
      window.clearInterval(resendTimer);
      resendTimer = null;
    }
    resendSeconds = 60;
    if (resendButton) {
      resendButton.disabled = true;
      resendButton.textContent = "Повторить через 60 сек.";
    }
  }

  function startResendTimer() {
    stopResendTimer();
    const update = () => {
      if (resendSeconds <= 0) {
        window.clearInterval(resendTimer);
        resendTimer = null;
        resendButton.disabled = false;
        resendButton.textContent = "Отправить код ещё раз";
        return;
      }
      resendButton.disabled = true;
      resendButton.textContent = `Повторить через ${resendSeconds} сек.`;
      resendSeconds -= 1;
    };
    update();
    resendTimer = window.setInterval(update, 1000);
  }

  function normalizePhone(value) {
    return String(value || "").trim().replace(/[\s()-]/g, "");
  }

  function isValidPhone(phone) {
    // E.164: leading +, country code, and up to 15 digits.
    return /^\+[1-9]\d{7,14}$/.test(phone);
  }

  function friendlyAuthError(error, action) {
    const message = String(error?.message || "").toLowerCase();
    if (error?.status === 429 || message.includes("rate limit") || message.includes("too many")) {
      return "Слишком много попыток. Подожди немного и попробуй снова.";
    }
    if (message.includes("sms") || message.includes("phone provider") || message.includes("provider is not enabled")) {
      return "Не удалось отправить SMS. Проверь настройки Phone Auth и SMS-провайдера в Supabase.";
    }
    if (action === "login" && (error?.status === 404 || message.includes("user not found"))) {
      return "Аккаунт с таким номером не найден. Выбери регистрацию.";
    }
    return error?.message || "Что-то пошло не так. Проверь данные и попробуй ещё раз.";
  }

  function setMode(nextMode) {
    mode = nextMode;
    const isRegister = mode === "register";
    phoneTitle.textContent = isRegister ? "Регистрация" : "Вход";
    phoneDescription.textContent = isRegister
      ? "Укажи имя и номер телефона. Мы отправим код для подтверждения."
      : "Введи номер телефона, привязанный к аккаунту. Мы отправим код для входа.";
    nameGroup.hidden = !isRegister;
    nameInput.required = isRegister;
    consentRow.hidden = !isRegister;
    consentInput.required = isRegister;
    showMessage(phoneError, "");
    showMessage(otpError, "");
    showScreen(phoneScreen);
    if (isRegister) nameInput.focus();
    else phoneInput.focus();
  }

  function showSuccess(user) {
    if (!user) return;
    stopResendTimer();
    const displayName = user.user_metadata?.display_name || user.user_metadata?.name || "Мой профиль";
    const phone = user.phone || pendingPhone || "Номер подтверждён";
    accountName.textContent = displayName;
    accountPhone.textContent = phone;
    showMessage(successError, "");
    showScreen(successScreen);
  }

  async function sendCode() {
    showMessage(phoneError, "");
    const phone = normalizePhone(phoneInput.value);
    const displayName = nameInput.value.trim();

    if (!isValidPhone(phone)) {
      showMessage(phoneError, "Введи номер в международном формате, например +358 40 123 4567.");
      phoneInput.focus();
      return;
    }

    if (mode === "register" && displayName.length < 2) {
      showMessage(phoneError, "Имя должно содержать хотя бы 2 символа.");
      nameInput.focus();
      return;
    }

    if (mode === "register" && !consentInput.checked) {
      showMessage(phoneError, "Чтобы создать аккаунт, подтверди согласие с Политикой конфиденциальности.");
      consentInput.focus();
      return;
    }

    setBusy(requestButton, true, "Отправить код", "Отправляем...");
    try {
      const options = { shouldCreateUser: mode === "register" };
      if (mode === "register") {
        options.data = { display_name: displayName };
      }

      const { error } = await client.auth.signInWithOtp({ phone, options });
      if (error) throw error;

      pendingPhone = phone;
      sentPhone.textContent = phone;
      otpInput.value = "";
      showMessage(otpError, "");
      showScreen(otpScreen);
      startResendTimer();
      otpInput.focus();
    } catch (error) {
      showMessage(phoneError, friendlyAuthError(error, mode));
    } finally {
      setBusy(requestButton, false, "Отправить код", "Отправляем...");
    }
  }

  async function verifyCode() {
    showMessage(otpError, "");
    const token = otpInput.value.trim();

    if (!/^\d{6}$/.test(token)) {
      showMessage(otpError, "Введи все 6 цифр из SMS.");
      otpInput.focus();
      return;
    }

    setBusy(verifyButton, true, "Подтвердить", "Проверяем...");
    try {
      const { data, error } = await client.auth.verifyOtp({
        phone: pendingPhone,
        token,
        type: "sms"
      });
      if (error) throw error;
      showSuccess(data.user || data.session?.user);
    } catch (error) {
      showMessage(otpError, friendlyAuthError(error, "verify"));
      otpInput.select();
    } finally {
      setBusy(verifyButton, false, "Подтвердить", "Проверяем...");
    }
  }

  async function resendCode() {
    if (resendButton.disabled || !pendingPhone) return;
    showMessage(otpError, "");
    resendButton.disabled = true;
    resendButton.textContent = "Отправляем...";
    try {
      const options = { shouldCreateUser: mode === "register" };
      if (mode === "register") {
        options.data = { display_name: nameInput.value.trim() };
      }
      const { error } = await client.auth.signInWithOtp({ phone: pendingPhone, options });
      if (error) throw error;
      startResendTimer();
      showMessage(otpError, "Новый код отправлен.");
    } catch (error) {
      showMessage(otpError, friendlyAuthError(error, mode));
      resendButton.disabled = false;
      resendButton.textContent = "Попробовать ещё раз";
    }
  }

  function returnToChoice() {
    stopResendTimer();
    mode = null;
    pendingPhone = "";
    phoneForm.reset();
    otpForm.reset();
    showMessage(phoneError, "");
    showMessage(otpError, "");
    showScreen(choiceScreen);
  }

  function returnToPhone() {
    stopResendTimer();
    otpForm.reset();
    showMessage(otpError, "");
    showScreen(phoneScreen);
  }

  async function signOut() {
    const button = byId("sign-out");
    button.disabled = true;
    button.textContent = "Выходим...";
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      pendingPhone = "";
      mode = null;
      phoneForm.reset();
      otpForm.reset();
      showScreen(choiceScreen);
    } catch (error) {
      showMessage(successError, error.message || "Не удалось выйти из аккаунта.");
    } finally {
      button.disabled = false;
      button.textContent = "Выйти из аккаунта";
    }
  }

  function init() {
    if (!window.supabase?.createClient) {
      showMessage(phoneError, "Не удалось загрузить библиотеку авторизации. Обнови страницу.");
      return;
    }

    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

    registerChoice.addEventListener("click", () => setMode("register"));
    loginChoice.addEventListener("click", () => setMode("login"));
    byId("back-to-choice").addEventListener("click", returnToChoice);
    byId("back-to-phone").addEventListener("click", returnToPhone);
    phoneForm.addEventListener("submit", (event) => {
      event.preventDefault();
      sendCode();
    });
    otpForm.addEventListener("submit", (event) => {
      event.preventDefault();
      verifyCode();
    });
    resendButton.addEventListener("click", resendCode);
    byId("sign-out").addEventListener("click", signOut);

    phoneInput.addEventListener("input", () => {
      phoneInput.value = phoneInput.value.replace(/[^\d+\s()-]/g, "").replace(/(?!^)\+/g, "");
      showMessage(phoneError, "");
    });
    otpInput.addEventListener("input", () => {
      otpInput.value = otpInput.value.replace(/\D/g, "").slice(0, 6);
      showMessage(otpError, "");
    });

    client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        showSuccess(session.user);
      } else if (event === "SIGNED_OUT") {
        stopResendTimer();
        showScreen(choiceScreen);
      }
    });

    client.auth.getSession().then(({ data, error }) => {
      if (error) {
        showMessage(phoneError, "Не удалось проверить сессию. Обнови страницу.");
        return;
      }
      if (data.session?.user) showSuccess(data.session.user);
    }).catch(() => {
      showMessage(phoneError, "Не удалось подключиться к сервису авторизации.");
    });
  }

  document.addEventListener("DOMContentLoaded", init, { once: true });
})();
