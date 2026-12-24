/**
 * DJ Johnny: event picker and booking form
 * djjohnnydenver.com
 */

document.addEventListener('DOMContentLoaded', () => {
  const root = document.documentElement;
  const find = (selector) => document.querySelector(selector);

  // ── Event picker ────────────────────────────────────────────────
  // Keys match the form's event_type values, which the Lambda validates
  const EVENTS = {
    wedding: {
      color: '#a3127a',
      title: 'Tu boda,', heading: 'Para tu boda', book: 'Reservar mi boda',
      included: ['Música para la ceremonia', 'Sets para el cóctel', 'Recepción y primer baile', 'Playlist hecha contigo'],
    },
    quinceanera: {
      color: '#5b1fa6',
      title: 'Tu quinceañera,', heading: 'Para tu quinceañera', book: 'Reservar mi quinceañera',
      included: ['Música para el vals', 'Sonido y luces LED', 'Micrófono para brindis', 'De ritmos latinos a Top 40'],
    },
    nightclub: {
      color: '#1238b0',
      title: 'Tu club,', heading: 'Para tu club', book: 'Reservar para mi club',
      included: ['Residencias en discotecas', 'Eventos en bares y lounges', 'Sets en festivales', 'Presentaciones especiales'],
    },
    corporate: {
      color: '#0b6b34',
      title: 'Tu evento,', heading: 'Para tu empresa', book: 'Reservar mi evento',
      included: ['Fiestas de empresa', 'Lanzamientos de productos', 'Galas de premios', 'Eventos de team building'],
    },
  };

  const photos = [...document.querySelectorAll('[data-photo]')];
  const pickerInputs = [...document.querySelectorAll('input[name="event"]')];
  const themeColor = find('meta[name="theme-color"]');
  const eventType = find('#event-type');

  const loadPhoto = (picture) => {
    const source = picture.querySelector('source[data-srcset]');
    const img = picture.querySelector('img[data-src]');
    if (source) {
      source.srcset = source.dataset.srcset;
      source.removeAttribute('data-srcset');
    }
    if (img) {
      img.src = img.dataset.src;
      img.removeAttribute('data-src');
    }
  };

  // Keep the current photo up until the next one is ready, so the hero never goes blank
  const showPhoto = async (key) => {
    const next = photos.find((picture) => picture.dataset.photo === key);
    loadPhoto(next);
    try {
      await next.querySelector('img').decode();
    } catch {
      // A photo that fails to load still switches; the room color shows behind it
    }
    if (root.dataset.event !== key) return; // a newer choice won

    photos.forEach((picture) => {
      const isLit = picture === next;
      picture.classList.toggle('is-lit', isLit);
      if (isLit) picture.removeAttribute('aria-hidden');
      else picture.setAttribute('aria-hidden', 'true');
    });
  };

  const selectEvent = (key, { announce = false } = {}) => {
    const event = EVENTS[key];
    if (!event) return;

    root.dataset.event = key;
    if (themeColor) themeColor.content = event.color;

    showPhoto(key);

    pickerInputs.forEach((input) => { input.checked = input.value === key; });
    find('[data-title]').textContent = event.title;
    find('[data-included-title]').textContent = event.heading;
    find('[data-book]').textContent = event.book;
    find('[data-included]').replaceChildren(...event.included.map((text) => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
    if (announce) {
      find('[data-status]').textContent = `${event.heading}: ${event.included.join(', ')}`;
    }
  };

  pickerInputs.forEach((input) => {
    input.addEventListener('change', () => {
      selectEvent(input.value, { announce: true });
      if (eventType) {
        eventType.value = input.value;
        setFieldError(eventType, '');
      }
    });
  });

  // Booking from the hero carries the chosen event into the form
  find('[data-book]').addEventListener('click', () => {
    if (!eventType) return;
    eventType.value = root.dataset.event;
    setFieldError(eventType, '');
  });

  // The form can change the event too. Types without their own photo keep the current one.
  eventType?.addEventListener('change', () => selectEvent(eventType.value));

  // Browsers may restore an earlier choice on reload, so match the page to it
  const restored = pickerInputs.find((input) => input.checked)?.value;
  if (restored && restored !== root.dataset.event) {
    selectEvent(restored);
    if (eventType) eventType.value = restored;
  }

  // Fetch the other photos once someone reaches for the picker, not on every visit
  const loadRemainingPhotos = () => photos.forEach(loadPhoto);
  ['pointerover', 'focusin'].forEach((type) => {
    find('.picker').addEventListener(type, loadRemainingPhotos, { once: true });
  });

  // ── Phone contact bar: step aside while the form is on screen ───
  const quickBar = find('.quick-bar');
  const contact = find('#contact');
  if (quickBar && contact && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      quickBar.classList.toggle('is-hidden', entry.isIntersecting);
    }, { rootMargin: '0px 0px -30% 0px' }).observe(contact);
  }

  // ── Booking form ────────────────────────────────────────────────
  // Public API Gateway endpoint (no secret, safe to commit).
  // See infra/README.md for the backend setup.
  const BOOKING_API_URL = 'https://8w2e2k3fe8.execute-api.us-west-2.amazonaws.com';
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const form = find('#booking-form');
  const successPanel = find('#form-success');
  const errorPanel = find('#form-error');

  function setFieldError(field, message) {
    const error = document.getElementById(`${field.id}-error`);
    if (!error) return;
    error.textContent = message;
    error.hidden = !message;
    if (message) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  }

  if (!form || !successPanel || !errorPanel) return;

  // Local date, not UTC: in the Denver evening, UTC is already tomorrow
  const today = () => {
    const now = new Date();
    const pad = (number) => String(number).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  };

  const dateField = form.querySelector('#event-date');
  const emailField = form.querySelector('#email');
  const requiredFields = [...form.querySelectorAll('[required]')];
  dateField.min = today();

  const errorFor = (field) => {
    const value = field.value.trim();
    if (!value) return field.dataset.missing;
    if (field === emailField && !EMAIL_PATTERN.test(value)) {
      return 'Revisa el correo. Debe verse así: nombre@ejemplo.com';
    }
    if (field === dateField && value < today()) return 'Elige una fecha de hoy en adelante.';
    return '';
  };

  // Once a field shows an error, clear it as soon as the value is fixed
  requiredFields.forEach((field) => {
    field.addEventListener('input', () => {
      if (field.hasAttribute('aria-invalid')) setFieldError(field, errorFor(field));
    });
  });

  const submitButton = form.querySelector('.booking-form__submit');
  const setSending = (isSending) => {
    submitButton.disabled = isSending;
    submitButton.textContent = isSending ? 'Enviando…' : 'Enviar solicitud';
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorPanel.hidden = true;

    requiredFields.forEach((field) => setFieldError(field, errorFor(field)));
    const firstInvalid = requiredFields.find((field) => field.hasAttribute('aria-invalid'));
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const valueOf = (selector) => form.querySelector(selector)?.value.trim() ?? '';
    // Keys are the snake_case names the Lambda expects; `website` is the honeypot
    const payload = {
      name: valueOf('#name'),
      email: valueOf('#email'),
      phone: valueOf('#phone'),
      event_date: valueOf('#event-date'),
      event_type: valueOf('#event-type'),
      venue: valueOf('#venue'),
      message: valueOf('#message'),
      website: valueOf('#website'),
    };

    setSending(true);
    try {
      const response = await fetch(BOOKING_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(`Request failed: ${response.status}`);

      form.reset();
      form.hidden = true;
      successPanel.hidden = false;
      successPanel.focus();
    } catch (error) {
      console.error('Booking submit failed:', error);
      errorPanel.hidden = false;
    } finally {
      setSending(false);
    }
  });

  find('#form-again')?.addEventListener('click', () => {
    successPanel.hidden = true;
    form.hidden = false;
    form.querySelector('#event-type').focus();
  });
});
