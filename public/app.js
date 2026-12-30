(() => {
  const state = {
    items: [],
    selectedItem: null,
    // Each slot: null | { type: 'existing', url: string } | { type: 'file', file: File, previewUrl: string }
    photoSlots: [null, null, null, null],
    searchTimer: null,
  };

  // Elements
  const loginView = document.getElementById('loginView');
  const appView = document.getElementById('appView');
  const loginForm = document.getElementById('loginForm');
  const loginUsername = document.getElementById('loginUsername');
  const loginPassword = document.getElementById('loginPassword');
  const togglePasswordBtn = document.getElementById('togglePasswordBtn');
  const loginError = document.getElementById('loginError');

  const statTotalItems = document.getElementById('statTotalItems');
  const statTotalQty = document.getElementById('statTotalQty');
  const searchInput = document.getElementById('searchInput');
  const filterCategory = document.getElementById('filterCategory');
  const filterCondition = document.getElementById('filterCondition');
  const itemsContainer = document.getElementById('itemsContainer');
  const emptyState = document.getElementById('emptyState');

  const itemModal = document.getElementById('itemModal');
  const itemModalTitle = document.getElementById('itemModalTitle');
  const itemForm = document.getElementById('itemForm');
  const itemIdInput = document.getElementById('itemId');
  const itemNameInput = document.getElementById('itemName');
  const itemCategoryInput = document.getElementById('itemCategory');
  const itemConditionInput = document.getElementById('itemCondition');
  const itemQuantityInput = document.getElementById('itemQuantity');
  const itemFunctionStatusInput = document.getElementById('itemFunctionStatus');
  const functionNoteField = document.getElementById('functionNoteField');
  const itemFunctionNoteInput = document.getElementById('itemFunctionNote');
  const itemDescriptionInput = document.getElementById('itemDescription');
  const analyzeAiBtn = document.getElementById('analyzeAiBtn');
  const saveItemBtn = document.getElementById('saveItemBtn');
  const formError = document.getElementById('formError');
  const multiPhotoInput = document.getElementById('multiPhotoInput');
  const cameraPhotoInput = document.getElementById('cameraPhotoInput');
  const attachSheet = document.getElementById('attachSheet');
  const attachBackdrop = document.getElementById('attachBackdrop');
  const attachCameraTile = document.getElementById('attachCameraTile');
  const attachCameraVideo = document.getElementById('attachCameraVideo');
  const attachCameraFallback = document.getElementById('attachCameraFallback');
  const attachGalleryTile = document.getElementById('attachGalleryTile');
  const attachMultiTile = document.getElementById('attachMultiTile');

  const isMobilePhone =
    /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
    (window.matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0 && window.innerWidth < 1024);

  let activeSlotIdx = 0;
  let cameraStream = null;

  const detailModal = document.getElementById('detailModal');
  const detailMainImg = document.getElementById('detailMainImg');
  const detailNoImg = document.getElementById('detailNoImg');
  const detailThumbs = document.getElementById('detailThumbs');
  const detailName = document.getElementById('detailName');
  const detailCategory = document.getElementById('detailCategory');
  const detailCondition = document.getElementById('detailCondition');
  const detailFunction = document.getElementById('detailFunction');
  const detailQuantity = document.getElementById('detailQuantity');
  const detailFunctionNote = document.getElementById('detailFunctionNote');
  const detailDescription = document.getElementById('detailDescription');
  const detailMeta = document.getElementById('detailMeta');

  const aiSettingsModal = document.getElementById('aiSettingsModal');
  const aiSettingsForm = document.getElementById('aiSettingsForm');
  const aiBaseUrlInput = document.getElementById('aiBaseUrl');
  const aiApiKeyInput = document.getElementById('aiApiKey');
  const aiKeyStatus = document.getElementById('aiKeyStatus');
  const aiModelInput = document.getElementById('aiModel');
  const aiModelList = document.getElementById('aiModelList');
  const aiSettingsError = document.getElementById('aiSettingsError');
  const loadModelsBtn = document.getElementById('loadModelsBtn');

  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2600);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function api(url, options = {}) {
    const res = await fetch(url, options);
    if (res.status === 401 && url !== '/api/login' && url !== '/api/me') {
      showLogin();
      throw new Error('Sesi habis, silakan login kembali.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Terjadi kesalahan.');
    }
    return data;
  }

  function showLogin() {
    appView.classList.add('hidden');
    loginView.classList.remove('hidden');
    loginPassword.value = '';
    loginError.classList.add('hidden');
  }

  function showApp() {
    loginView.classList.add('hidden');
    appView.classList.remove('hidden');
    loadItems();
  }

  async function checkSession() {
    try {
      await api('/api/me');
      showApp();
    } catch {
      showLogin();
    }
  }

  // Login / Logout
  togglePasswordBtn.addEventListener('click', () => {
    const isPass = loginPassword.type === 'password';
    loginPassword.type = isPass ? 'text' : 'password';
    togglePasswordBtn.textContent = isPass ? 'Tutup' : 'Lihat';
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.classList.add('hidden');
    const btn = document.getElementById('loginSubmitBtn');
    btn.disabled = true;
    try {
      await api('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.value.trim(),
          password: loginPassword.value,
        }),
      });
      showApp();
    } catch (err) {
      loginError.textContent = err.message;
      loginError.classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST' });
    showLogin();
  });

  document.getElementById('exportCsvBtn').addEventListener('click', () => {
    window.location.href = '/api/export/csv';
  });

  // Load & Render Items
  async function loadItems() {
    const params = new URLSearchParams();
    if (searchInput.value.trim()) params.set('search', searchInput.value.trim());
    if (filterCategory.value) params.set('category', filterCategory.value);
    if (filterCondition.value) params.set('condition', filterCondition.value);

    try {
      const data = await api(`/api/items?${params.toString()}`);
      state.items = data.items || [];
      statTotalItems.textContent = data.stats?.totalItems ?? 0;
      statTotalQty.textContent = data.stats?.totalQuantity ?? 0;
      renderItems();
    } catch (err) {
      showToast(err.message);
    }
  }

  function getItemPhotos(item) {
    return [item.photo1, item.photo2, item.photo3, item.photo4].filter(Boolean);
  }

  function renderItems() {
    if (!state.items.length) {
      itemsContainer.innerHTML = '';
      emptyState.classList.remove('hidden');
      return;
    }
    emptyState.classList.add('hidden');
    itemsContainer.innerHTML = state.items
      .map((item) => {
        const photos = getItemPhotos(item);
        const thumbHtml = photos.length
          ? `<img src="${escapeHtml(photos[0])}" alt="${escapeHtml(item.name)}" loading="lazy" />
             <span class="photo-count-pill">${photos.length}/4</span>`
          : `<span>No Foto</span>`;
        const condClass = item.condition === 'baru' ? 'badge-baru' : 'badge-bekas';
        const fnStatus = item.function_status || 'Normal';
        const fnClass = fnStatus === 'minus' ? 'badge-minus' : 'badge-normal';
        const descHtml = item.description
          ? `<p class="item-desc-preview">${escapeHtml(item.description)}</p>`
          : '';
        return `
          <article class="item-card" data-id="${item.id}">
            <div class="item-thumb">${thumbHtml}</div>
            <div class="item-body">
              <h3 class="item-name">${escapeHtml(item.name)}</h3>
              <div class="badges-row">
                <span class="badge badge-cat">${escapeHtml(item.category)}</span>
                <span class="badge ${condClass}">${escapeHtml(item.condition)}</span>
                <span class="badge ${fnClass}">${escapeHtml(fnStatus)}</span>
                <span class="badge badge-qty">Stok: ${item.quantity}</span>
              </div>
              ${descHtml}
            </div>
          </article>
        `;
      })
      .join('');
  }

  itemsContainer.addEventListener('click', (e) => {
    const card = e.target.closest('.item-card');
    if (!card) return;
    const id = Number(card.dataset.id);
    const item = state.items.find((x) => x.id === id);
    if (item) openDetailModal(item);
  });

  searchInput.addEventListener('input', () => {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(loadItems, 250);
  });
  filterCategory.addEventListener('change', loadItems);
  filterCondition.addEventListener('change', loadItems);

  // Image Compression for Mobile Speed
  async function compressImage(file) {
    if (!file || !file.type.startsWith('image/')) return file;
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(file);
            const base = (file.name || 'foto').replace(/\.[^.]+$/, '');
            resolve(new File([blob], `${base}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.82
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    });
  }

  // Photo Slots Management
  function clearPhotoSlots() {
    for (let i = 0; i < 4; i++) {
      const slot = state.photoSlots[i];
      if (slot?.type === 'file' && slot.previewUrl) {
        URL.revokeObjectURL(slot.previewUrl);
      }
      state.photoSlots[i] = null;
    }
    renderPhotoSlots();
  }

  function renderPhotoSlots() {
    document.querySelectorAll('.photo-slot').forEach((el) => {
      const idx = Number(el.dataset.slot);
      const data = state.photoSlots[idx];
      const img = el.querySelector('.slot-preview');
      const placeholder = el.querySelector('.slot-placeholder');
      const removeBtn = el.querySelector('.slot-remove');

      if (data) {
        const src = data.type === 'existing' ? data.url : data.previewUrl;
        img.src = src;
        img.classList.remove('hidden');
        placeholder.classList.add('hidden');
        removeBtn.classList.remove('hidden');
        el.classList.add('has-photo');
      } else {
        img.src = '';
        img.classList.add('hidden');
        placeholder.classList.remove('hidden');
        removeBtn.classList.add('hidden');
        el.classList.remove('has-photo');
      }
    });
  }

  async function setSlotFile(idx, rawFile) {
    const compressed = await compressImage(rawFile);
    const prev = state.photoSlots[idx];
    if (prev?.type === 'file' && prev.previewUrl) {
      URL.revokeObjectURL(prev.previewUrl);
    }
    state.photoSlots[idx] = {
      type: 'file',
      file: compressed,
      previewUrl: URL.createObjectURL(compressed),
    };
    renderPhotoSlots();
  }

  function stopCameraStream() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    attachCameraVideo.srcObject = null;
    attachCameraVideo.classList.add('hidden');
    attachCameraFallback.classList.remove('hidden');
  }

  function closeAttachSheet() {
    attachSheet.classList.add('hidden');
    stopCameraStream();
  }

  async function openAttachSheet(slotIdx) {
    activeSlotIdx = slotIdx;
    attachSheet.classList.remove('hidden');

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        attachCameraVideo.srcObject = cameraStream;
        attachCameraVideo.classList.remove('hidden');
        attachCameraFallback.classList.add('hidden');
      } catch {
        stopCameraStream();
      }
    }
  }

  attachBackdrop.addEventListener('click', closeAttachSheet);

  attachCameraTile.addEventListener('click', () => {
    if (cameraStream && attachCameraVideo.videoWidth > 0) {
      const canvas = document.createElement('canvas');
      canvas.width = attachCameraVideo.videoWidth;
      canvas.height = attachCameraVideo.videoHeight;
      canvas.getContext('2d').drawImage(attachCameraVideo, 0, 0);
      canvas.toBlob(
        async (blob) => {
          closeAttachSheet();
          if (blob) {
            const file = new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
            await setSlotFile(activeSlotIdx, file);
          }
        },
        'image/jpeg',
        0.88
      );
    } else {
      closeAttachSheet();
      cameraPhotoInput.click();
    }
  });

  attachGalleryTile.addEventListener('click', () => {
    const slotInput = document.querySelector(`.slot-input[data-slot="${activeSlotIdx}"]`);
    closeAttachSheet();
    if (slotInput) slotInput.click();
  });

  attachMultiTile.addEventListener('click', () => {
    closeAttachSheet();
    multiPhotoInput.click();
  });

  document.querySelectorAll('.photo-slot').forEach((el) => {
    const idx = Number(el.dataset.slot);
    const input = el.querySelector('.slot-input');
    const removeBtn = el.querySelector('.slot-remove');

    el.addEventListener('click', (e) => {
      if (e.target === removeBtn) return;
      if (isMobilePhone) {
        openAttachSheet(idx);
      } else {
        input.click();
      }
    });

    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.value = '';
      if (file) await setSlotFile(idx, file);
    });

    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const prev = state.photoSlots[idx];
      if (prev?.type === 'file' && prev.previewUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      state.photoSlots[idx] = null;
      renderPhotoSlots();
    });
  });

  multiPhotoInput.addEventListener('change', async () => {
    const files = Array.from(multiPhotoInput.files || []).slice(0, 4);
    multiPhotoInput.value = '';
    if (!files.length) return;

    let fileIdx = 0;
    for (let slotIdx = 0; slotIdx < 4 && fileIdx < files.length; slotIdx++) {
      if (!state.photoSlots[slotIdx]) {
        await setSlotFile(slotIdx, files[fileIdx++]);
      }
    }
    // If remaining files exist, overwrite from slot 0
    for (let slotIdx = 0; slotIdx < 4 && fileIdx < files.length; slotIdx++) {
      await setSlotFile(slotIdx, files[fileIdx++]);
    }
  });

  if (cameraPhotoInput) {
    cameraPhotoInput.addEventListener('change', async () => {
      const file = cameraPhotoInput.files?.[0];
      cameraPhotoInput.value = '';
      if (!file) return;
      await setSlotFile(activeSlotIdx, file);
    });
  }

  function syncFunctionNoteField() {
    const isMinus = itemFunctionStatusInput.value === 'minus';
    functionNoteField.classList.toggle('hidden', !isMinus);
    itemFunctionNoteInput.required = isMinus;
    if (!isMinus) {
      itemFunctionNoteInput.value = '';
    }
  }

  itemFunctionStatusInput.addEventListener('change', () => {
    syncFunctionNoteField();
    if (itemFunctionStatusInput.value === 'minus') {
      itemFunctionNoteInput.focus();
    }
  });

  // Add / Edit Modal
  function openItemModal(item = null) {
    clearPhotoSlots();
    formError.classList.add('hidden');

    if (item) {
      itemModalTitle.textContent = 'Edit Barang';
      itemIdInput.value = item.id;
      itemNameInput.value = item.name;
      itemCategoryInput.value = item.category;
      itemConditionInput.value = item.condition;
      itemQuantityInput.value = item.quantity;
      itemFunctionStatusInput.value = item.function_status || 'Normal';
      itemFunctionNoteInput.value = item.function_note || '';
      itemDescriptionInput.value = item.description || '';
      syncFunctionNoteField();
      [item.photo1, item.photo2, item.photo3, item.photo4].forEach((url, i) => {
        if (url) state.photoSlots[i] = { type: 'existing', url };
      });
      renderPhotoSlots();
    } else {
      itemModalTitle.textContent = 'Tambah Barang';
      itemIdInput.value = '';
      itemForm.reset();
      itemQuantityInput.value = 1;
      itemFunctionStatusInput.value = 'Normal';
      itemFunctionNoteInput.value = '';
      itemDescriptionInput.value = '';
      syncFunctionNoteField();
    }

    itemModal.classList.remove('hidden');
  }

  document.getElementById('addBtnDesktop').addEventListener('click', () => openItemModal());
  document.getElementById('addBtnMobile').addEventListener('click', () => openItemModal());

  document.getElementById('qtyMinus').addEventListener('click', () => {
    const val = Math.max(1, (Number.parseInt(itemQuantityInput.value, 10) || 1) - 1);
    itemQuantityInput.value = val;
  });

  document.getElementById('qtyPlus').addEventListener('click', () => {
    const val = Math.max(1, (Number.parseInt(itemQuantityInput.value, 10) || 0) + 1);
    itemQuantityInput.value = val;
  });

  itemForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.classList.add('hidden');

    const fd = new FormData();
    fd.append('name', itemNameInput.value.trim());
    fd.append('category', itemCategoryInput.value);
    fd.append('condition', itemConditionInput.value);
    fd.append('quantity', itemQuantityInput.value);
    fd.append('functionStatus', itemFunctionStatusInput.value);
    fd.append('functionNote', itemFunctionNoteInput.value.trim());
    fd.append('description', itemDescriptionInput.value.trim());

    state.photoSlots.forEach((slot, idx) => {
      const n = idx + 1;
      if (slot?.type === 'file') {
        fd.append(`photo${n}`, slot.file);
      } else if (slot?.type === 'existing') {
        fd.append(`existingPhoto${n}`, slot.url);
      }
    });

    const editId = itemIdInput.value;
    saveItemBtn.disabled = true;
    saveItemBtn.textContent = 'Menyimpan...';

    try {
      if (editId) {
        await api(`/api/items/${editId}`, { method: 'PUT', body: fd });
        showToast('Barang berhasil diperbarui');
      } else {
        await api('/api/items', { method: 'POST', body: fd });
        showToast('Barang berhasil ditambahkan');
      }
      itemModal.classList.add('hidden');
      clearPhotoSlots();
      await loadItems();
    } catch (err) {
      formError.textContent = err.message;
      formError.classList.remove('hidden');
    } finally {
      saveItemBtn.disabled = false;
      saveItemBtn.textContent = 'Simpan Barang';
    }
  });

  // Detail Modal
  function openDetailModal(item) {
    state.selectedItem = item;
    const photos = getItemPhotos(item);

    detailName.textContent = item.name;
    detailCategory.textContent = item.category;
    detailCondition.textContent = item.condition;
    detailCondition.className = `badge ${item.condition === 'baru' ? 'badge-baru' : 'badge-bekas'}`;

    const fnStatus = item.function_status || 'Normal';
    detailFunction.textContent = `Fungsi: ${fnStatus}`;
    detailFunction.className = `badge ${fnStatus === 'minus' ? 'badge-minus' : 'badge-normal'}`;

    detailQuantity.textContent = `Jumlah: ${item.quantity}`;

    if (fnStatus === 'minus' && item.function_note) {
      detailFunctionNote.textContent = `Minus: ${item.function_note}`;
      detailFunctionNote.classList.remove('hidden');
    } else {
      detailFunctionNote.textContent = '';
      detailFunctionNote.classList.add('hidden');
    }

    if (item.description) {
      detailDescription.textContent = item.description;
      detailDescription.classList.remove('hidden');
    } else {
      detailDescription.textContent = '';
      detailDescription.classList.add('hidden');
    }

    const dt = new Date(item.created_at);
    detailMeta.textContent = `Diinput: ${dt.toLocaleString('id-ID')}`;

    if (photos.length) {
      detailMainImg.src = photos[0];
      detailMainImg.classList.remove('hidden');
      detailNoImg.classList.add('hidden');
      detailThumbs.innerHTML = photos
        .map(
          (url, i) => `
            <button type="button" class="detail-thumb-btn ${i === 0 ? 'active' : ''}" data-url="${escapeHtml(url)}">
              <img src="${escapeHtml(url)}" alt="Foto ${i + 1}" />
            </button>
          `
        )
        .join('');
    } else {
      detailMainImg.src = '';
      detailMainImg.classList.add('hidden');
      detailNoImg.classList.remove('hidden');
      detailThumbs.innerHTML = '';
    }

    detailModal.classList.remove('hidden');
  }

  detailThumbs.addEventListener('click', (e) => {
    const btn = e.target.closest('.detail-thumb-btn');
    if (!btn) return;
    detailMainImg.src = btn.dataset.url;
    detailThumbs.querySelectorAll('.detail-thumb-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
  });

  document.getElementById('copyInfoBtn').addEventListener('click', async () => {
    const item = state.selectedItem;
    if (!item) return;
    const fnStatus = item.function_status || 'Normal';
    const fnText = fnStatus === 'minus' && item.function_note
      ? `minus (${item.function_note})`
      : fnStatus;
    const lines = [
      item.name,
      `Kategori: ${item.category}`,
      `Kondisi: ${item.condition}`,
      `Fungsi: ${fnText}`,
      `Stok: ${item.quantity}`,
    ];
    if (item.description) {
      lines.push('', 'Spesifikasi:', item.description);
    }
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast('Info barang disalin ke clipboard');
    } catch {
      showToast('Gagal menyalin ke clipboard');
    }
  });

  document.getElementById('detailEditBtn').addEventListener('click', () => {
    const item = state.selectedItem;
    if (!item) return;
    detailModal.classList.add('hidden');
    openItemModal(item);
  });

  document.getElementById('detailDeleteBtn').addEventListener('click', async () => {
    const item = state.selectedItem;
    if (!item) return;
    if (!confirm(`Hapus "${item.name}" dari database?`)) return;
    try {
      await api(`/api/items/${item.id}`, { method: 'DELETE' });
      detailModal.classList.add('hidden');
      showToast('Barang dihapus');
      await loadItems();
    } catch (err) {
      showToast(err.message);
    }
  });

  // Close Modals
  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => {
      const targetId = el.dataset.close;
      document.getElementById(targetId).classList.add('hidden');
      if (targetId === 'itemModal') clearPhotoSlots();
    });
  });

  // AI Settings & Image Analysis (RawRouter)
  async function openAiSettingsModal(notice = '') {
    aiSettingsError.classList.add('hidden');
    if (notice) {
      aiSettingsError.textContent = notice;
      aiSettingsError.classList.remove('hidden');
    }
    try {
      const data = await api('/api/settings/ai');
      aiBaseUrlInput.value = data.baseUrl || 'https://rawrouter.web.id/v1';
      aiModelInput.value = data.model || 'gpt-6-luna';
      aiApiKeyInput.value = '';
      aiKeyStatus.textContent = data.hasApiKey
        ? `API Key tersimpan (${data.apiKeyPreview})`
        : 'Belum ada API Key tersimpan.';
    } catch (err) {
      showToast(err.message);
    }
    aiSettingsModal.classList.remove('hidden');
  }

  document.getElementById('aiSettingsBtn').addEventListener('click', () => openAiSettingsModal());

  aiSettingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    aiSettingsError.classList.add('hidden');
    const btn = document.getElementById('saveAiSettingsBtn');
    btn.disabled = true;
    try {
      await api('/api/settings/ai', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: aiBaseUrlInput.value.trim(),
          model: aiModelInput.value.trim(),
          apiKey: aiApiKeyInput.value.trim(),
        }),
      });
      aiSettingsModal.classList.add('hidden');
      showToast('Pengaturan AI RawRouter disimpan');
    } catch (err) {
      aiSettingsError.textContent = err.message;
      aiSettingsError.classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  });

  loadModelsBtn.addEventListener('click', async () => {
    loadModelsBtn.disabled = true;
    loadModelsBtn.textContent = 'Memuat...';
    try {
      const data = await api('/api/ai/models');
      aiModelList.innerHTML = (data.models || [])
        .map((m) => `<option value="${escapeHtml(m)}"></option>`)
        .join('');
      showToast(`${(data.models || []).length} model ditemukan`);
    } catch (err) {
      showToast(err.message);
    } finally {
      loadModelsBtn.disabled = false;
      loadModelsBtn.textContent = 'Muat Daftar Model';
    }
  });

  analyzeAiBtn.addEventListener('click', async () => {
    const filled = state.photoSlots.filter(Boolean);
    if (!filled.length) {
      showToast('Tambahkan minimal 1 foto barang dulu untuk dianalisa AI.');
      return;
    }

    const fd = new FormData();
    fd.append('name', itemNameInput.value.trim());
    fd.append('category', itemCategoryInput.value);
    for (const slot of filled) {
      if (slot.type === 'file') {
        fd.append('photos', slot.file);
      } else if (slot.type === 'existing') {
        fd.append('existingUrls', slot.url);
      }
    }

    analyzeAiBtn.disabled = true;
    analyzeAiBtn.textContent = '⏳ Menganalisa...';
    formError.classList.add('hidden');

    try {
      const res = await fetch('/api/ai/analyze', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        showLogin();
        return;
      }
      if (!res.ok) {
        if (data.code === 'AI_NOT_CONFIGURED') {
          openAiSettingsModal(data.error);
          return;
        }
        throw new Error(data.error || 'Gagal menganalisa gambar.');
      }
      itemDescriptionInput.value = data.description;
      showToast('Deskripsi spesifikasi dibuat oleh AI');
    } catch (err) {
      formError.textContent = err.message;
      formError.classList.remove('hidden');
    } finally {
      analyzeAiBtn.disabled = false;
      analyzeAiBtn.textContent = '✨ Analisa AI';
    }
  });

  checkSession();
})();
