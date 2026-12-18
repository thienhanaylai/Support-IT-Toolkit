(() => {
  const servicePath = "/cloud-service-manager/manager/cloud-service-detail.xhtml";
  const createPath = "/computing-manager/manager/computing/computing_create.xhtml";
  const createPlusPath = "/computing-manager/manager/computing/computing_create_plus.xhtml";
  const detailPath = "/computing-manager/manager/computing/computing_detail.xhtml";
  const ticketListPath = "/crm/pages/ticket/index.xhtml";
  const computingListPath = "/computing-manager/manager/computing/computing.xhtml";
  if (location.origin !== "https://portal.longvan.vn") return;
  // Defense in depth: error pages are Portal's own and must stay untouched.
  if (location.pathname.endsWith("/error.xhtml")) return;

  const state = {
    busy: false,
    text: "",
    kind: "",
    config: null,
    passwordBusy: false,
    passwordText: "",
    passwordKind: "",
    passwordOptions: null,
    passwordOptionsExpanded: false,
    passwordOptionsLoading: false,
    passwordOptionsDraft: null,
    passwordOptionsSaving: false,
    passwordOptionsNotice: "",
    passwordValue: "",
    passwordCopied: false,
    vmName: "",
    vmNameBusy: false,
    vmNameText: "",
    vmNameKind: "",
    vmInfoBusy: false,
    vmInfoCopied: false,
    vmInfoText: "",
    vmInfoKind: "",
    vmComposerOpen: false,
    vmComposerLoading: false,
    vmComposerCopying: false,
    vmComposerTemplateBusy: false,
    vmComposerVmText: "",
    vmComposerExtraText: "",
    vmComposerTagGroups: [],
    vmComposerTemplates: [],
    vmComposerSelectedTemplateId: "",
    vmComposerText: "",
    vmComposerKind: "",
    vmComposerTheme: "light",
    otpBusy: false,
    otpLoaded: false,
    otpCodes: [],
    otpSelectedId: "",
    otpMenuOpen: false,
    otpText: "",
    otpKind: "",
    monitorSignature: "",
  };
  const defaultPasswordOptions = {
    length: 16,
    specialCount: 3,
    numbers: true,
    lowercase: true,
    uppercase: true,
    special: true,
    excludeEnabled: false,
    excludeChars: "",
  };
  let renderQueued = false;
  let stopped = false;
  let vmInfoToastTimer = 0;
  let vmInfoCopiedTimer = 0;
  let otpRefreshTimer = 0;
  let monitorReloadTimer = 0;
  let monitorTitleTimer = 0;
  let runtimeMessageHandler = null;
  const otpMenuId = "it-toolkit-otp-menu-popover";
  const monitorSelectionPrefix = "it-toolkit-monitor-selected:";

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function configText(config) {
    const describe = (name, id) => (name && id && name !== id ? `${name} (${id})` : name || id || "Không có");
    const vmName = state.vmName ? ` · Tên VM: ${state.vmName}` : "";
    return `${config.cpu} Core · ${config.ramGB} GB RAM · ${config.internetMbps} Mb/s · ${config.diskGB} GB ${config.diskType.replace("_STORAGE", "")} · OS: ${describe(config.os, config.osId)} · Loại dịch vụ: ${describe(config.serviceType, config.serviceTypeId)} · Site Provider: ${describe(config.siteProvider, config.siteProviderId)}${vmName}`;
  }

  function setStatus(text, kind = "") {
    state.text = text;
    state.kind = kind;
    scheduleRender();
  }

  function setPasswordStatus(text, kind = "") {
    state.passwordText = text;
    state.passwordKind = kind;
    scheduleRender();
  }

  function messageError(error) {
    const text = error instanceof Error ? error.message : String(error);
    return /extension context invalidated|cannot read properties of undefined \(reading ['"]sendMessage['"]\)|runtime\.sendMessage.*undefined/i.test(
      text,
    )
      ? new Error("Extension vừa được tải lại hoặc cập nhật. Hãy refresh trang Portal rồi thử lại.")
      : error instanceof Error
        ? error
        : new Error(text);
  }

  // sendMessage can throw synchronously when this page still has an old content
  // script after the extension is reloaded. Convert both sync and async failures
  // into a rejected Promise so callers always handle them without an uncaught error.
  function sendMessage(message) {
    try {
      if (!globalThis.chrome?.runtime?.sendMessage) {
        throw new Error("Cannot read properties of undefined (reading 'sendMessage')");
      }
      return Promise.resolve(globalThis.chrome.runtime.sendMessage(message)).catch(error => {
        throw messageError(error);
      });
    } catch (error) {
      return Promise.reject(messageError(error));
    }
  }

  async function copyConfig() {
    if (state.busy) return;
    state.busy = true;
    setStatus("Đang đọc CORE, RAM, Internet và STORAGE...", "working");
    try {
      const response = await sendMessage({ type: "toolkit:copy-vm-config" });
      if (response?.error) throw new Error(response.error);
      state.config = response.config;
      state.vmName = typeof response?.vmName === "string" ? response.vmName.trim() : "";
      setStatus(`Đã sao chép: ${configText(response.config)}. Mở trang Tạo computing để dán.`, "success");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error), "error");
    } finally {
      state.busy = false;
      scheduleRender();
    }
  }

  async function copyCurrentVmInfo() {
    if (state.vmInfoBusy) return;
    state.vmInfoBusy = true;
    state.vmInfoCopied = false;
    state.vmInfoText = "Đang đọc VM...";
    state.vmInfoKind = "working";
    scheduleRender();
    try {
      const response = await sendMessage({ type: "toolkit:get-current-vm-info" });
      if (response?.error) throw new Error(response.error);
      if (!response?.text) throw new Error("Không có thông tin VM để sao chép.");
      await navigator.clipboard.writeText(response.text);
      state.vmInfoText = `Đã sao chép ${response.info?.computingName || "thông tin VM"}`;
      state.vmInfoKind = "success";
      state.vmInfoCopied = true;
      window.clearTimeout(vmInfoCopiedTimer);
      vmInfoCopiedTimer = window.setTimeout(() => {
        state.vmInfoCopied = false;
        scheduleRender();
      }, 1000);
    } catch (error) {
      window.clearTimeout(vmInfoCopiedTimer);
      state.vmInfoCopied = false;
      state.vmInfoText = error instanceof Error ? error.message : String(error);
      state.vmInfoKind = "error";
    } finally {
      state.vmInfoBusy = false;
      scheduleRender();
    }
  }

  function setPortalToolsEnabled(enabled) {
    document.documentElement.classList.toggle("it-toolkit-portal-disabled", !enabled);
    if (!enabled) {
      state.passwordOptionsExpanded = false;
      state.vmComposerOpen = false;
      state.otpMenuOpen = false;
      document.querySelector(".it-toolkit-vm-composer-overlay")?.remove();
      document.getElementById("it-toolkit-password-options-popover")?.setAttribute("hidden", "");
      const otpMenu = document.getElementById(otpMenuId);
      if (otpMenu) otpMenu.hidden = true;
    }
    scheduleRender();
  }

  function closeVmComposer() {
    state.vmComposerOpen = false;
    state.vmComposerLoading = false;
    state.vmComposerCopying = false;
    state.vmComposerTemplateBusy = false;
    state.vmComposerText = "";
    state.vmComposerKind = "";
    scheduleRender();
  }

  async function openVmComposer() {
    if (state.vmComposerLoading) return;
    state.vmComposerOpen = true;
    state.vmComposerLoading = true;
    state.vmComposerCopying = false;
    state.vmComposerTemplateBusy = false;
    state.vmComposerVmText = "";
    state.vmComposerExtraText = "";
    state.vmComposerTagGroups = [];
    state.vmComposerTemplates = [];
    state.vmComposerSelectedTemplateId = "";
    state.vmComposerText = "Đang tải thông tin VM, template và Tag Element...";
    state.vmComposerKind = "working";
    scheduleRender();
    try {
      const [vmResponse, tagResponse, templateResponse] = await Promise.all([
        sendMessage({ type: "toolkit:get-current-vm-info" }),
        sendMessage({ type: "toolkit:get-tag-elements" }),
        sendMessage({ type: "toolkit:get-message-templates" }),
      ]);
      if (vmResponse?.error) throw new Error(vmResponse.error);
      if (tagResponse?.error) throw new Error(tagResponse.error);
      if (templateResponse?.error) throw new Error(templateResponse.error);
      if (!vmResponse?.text) throw new Error("Không có thông tin VM để soạn nội dung.");
      state.vmComposerVmText = vmResponse.text;
      state.vmComposerTagGroups = Array.isArray(tagResponse?.groups) ? tagResponse.groups : [];
      state.vmComposerTemplates = Array.isArray(templateResponse?.templates) ? templateResponse.templates : [];
      state.vmComposerTheme = tagResponse?.theme === "dark" ? "dark" : "light";
      state.vmComposerText = "";
      state.vmComposerKind = "";
    } catch (error) {
      state.vmComposerText = error instanceof Error ? error.message : String(error);
      state.vmComposerKind = "error";
    } finally {
      state.vmComposerLoading = false;
      scheduleRender();
    }
  }

  function tagGroupText(group) {
    if (!Array.isArray(group?.members)) return "";
    return group.members
      .map(member => {
        const name = typeof member?.name === "string" ? member.name.trim() : "";
        const elementId = typeof member?.elementId === "string" ? member.elementId.trim() : "";
        return name && elementId ? `[${name}](https://matrix.to/#/${elementId})` : "";
      })
      .filter(Boolean)
      .join("\n");
  }

  function addTagGroupToComposer(group) {
    const text = tagGroupText(group);
    if (!text) {
      state.vmComposerText = `Lĩnh vực ${group?.name || ""} chưa có thành viên.`;
      state.vmComposerKind = "error";
      scheduleRender();
      return false;
    }
    state.vmComposerExtraText = [state.vmComposerExtraText.trim(), text].filter(Boolean).join("\n\n");
    state.vmComposerText = "";
    state.vmComposerKind = "";
    scheduleRender();
    return true;
  }

  function flashAddedButton(button, label) {
    if (button.dataset.addedTimer) window.clearTimeout(Number(button.dataset.addedTimer));
    button.classList.remove("is-added");
    void button.offsetWidth;
    button.classList.add("is-added");
    button.textContent = `✓ ${label}`;
    button.dataset.addedTimer = String(
      window.setTimeout(() => {
        button.classList.remove("is-added");
        button.textContent = label;
        delete button.dataset.addedTimer;
      }, 700),
    );
  }

  function insertSelectedTemplate() {
    const template = state.vmComposerTemplates.find(item => item.id === state.vmComposerSelectedTemplateId);
    if (!template) {
      state.vmComposerText = "Hãy chọn template cần chèn.";
      state.vmComposerKind = "error";
      scheduleRender();
      return;
    }
    state.vmComposerExtraText = [state.vmComposerExtraText.trim(), template.content.trim()].filter(Boolean).join("\n\n");
    state.vmComposerText = `Đã chèn template ${template.name}.`;
    state.vmComposerKind = "success";
    scheduleRender();
  }

  async function saveCurrentTemplate() {
    if (state.vmComposerTemplateBusy || state.vmComposerLoading) return;
    const content = state.vmComposerExtraText.trim();
    if (!content) {
      state.vmComposerText = "Hãy nhập ghi chú hoặc nội dung bổ sung trước khi lưu.";
      state.vmComposerKind = "error";
      scheduleRender();
      return;
    }
    const selected = state.vmComposerTemplates.find(item => item.id === state.vmComposerSelectedTemplateId);
    const name = window.prompt("Tên template tin nhắn:", selected?.name || "");
    if (name === null) return;
    state.vmComposerTemplateBusy = true;
    state.vmComposerText = "Đang lưu template...";
    state.vmComposerKind = "working";
    scheduleRender();
    try {
      const response = await sendMessage({
        type: "toolkit:save-message-template",
        templateId: selected?.id,
        name,
        content,
      });
      if (response?.error) throw new Error(response.error);
      state.vmComposerTemplates = Array.isArray(response?.templates) ? response.templates : [];
      state.vmComposerSelectedTemplateId = response?.template?.id || "";
      state.vmComposerText = selected ? "Đã cập nhật template." : "Đã lưu template mới.";
      state.vmComposerKind = "success";
    } catch (error) {
      state.vmComposerText = error instanceof Error ? error.message : String(error);
      state.vmComposerKind = "error";
    } finally {
      state.vmComposerTemplateBusy = false;
      scheduleRender();
    }
  }

  async function copyVmComposer() {
    if (state.vmComposerCopying || state.vmComposerLoading) return;
    const combined = [state.vmComposerVmText.trim(), state.vmComposerExtraText.trim()].filter(Boolean).join("\n\n");
    if (!combined) {
      state.vmComposerText = "Chưa có nội dung để sao chép.";
      state.vmComposerKind = "error";
      scheduleRender();
      return;
    }
    state.vmComposerCopying = true;
    state.vmComposerText = "Đang sao chép...";
    state.vmComposerKind = "working";
    scheduleRender();
    try {
      await navigator.clipboard.writeText(combined);
      state.vmInfoText = "Đã sao chép toàn bộ nội dung nâng cao.";
      state.vmInfoKind = "success";
      state.vmInfoCopied = true;
      closeVmComposer();
    } catch (error) {
      state.vmComposerText = error instanceof Error ? error.message : "Không thể sao chép nội dung.";
      state.vmComposerKind = "error";
    } finally {
      state.vmComposerCopying = false;
      scheduleRender();
    }
  }

  function renderVmComposer() {
    let overlay = document.querySelector(".it-toolkit-vm-composer-overlay");
    if (!state.vmComposerOpen) {
      overlay?.remove();
      return;
    }
    if (!overlay) {
      overlay = element("div", "it-toolkit-vm-composer-overlay");
      const dialog = element("div", "it-toolkit-vm-composer");
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      dialog.setAttribute("aria-labelledby", "it-toolkit-vm-composer-title");
      const header = element("div", "it-toolkit-vm-composer-header");
      const titleWrap = element("div");
      const title = element("strong", "", "Copy VM");
      title.id = "it-toolkit-vm-composer-title";
      titleWrap.append(title);
      const close = element("button", "it-toolkit-vm-composer-close", "×");
      close.type = "button";
      close.setAttribute("aria-label", "Đóng");
      close.addEventListener("click", closeVmComposer);
      header.append(titleWrap, close);

      const vmLabel = element("label", "it-toolkit-vm-composer-field");
      const vmText = element("textarea", "it-toolkit-vm-composer-vm");
      vmText.rows = 8;
      vmText.setAttribute("aria-label", "Thông tin VM");
      vmText.addEventListener("input", () => {
        state.vmComposerVmText = vmText.value;
      });
      vmLabel.append(vmText);

      const extraLabel = element("label", "it-toolkit-vm-composer-field");
      const extraText = element("textarea", "it-toolkit-vm-composer-extra");
      extraText.rows = 5;
      extraText.placeholder = "Ghi chú, template hoặc liên hệ...";
      extraText.setAttribute("aria-label", "Nội dung bổ sung");
      extraText.addEventListener("input", () => {
        state.vmComposerExtraText = extraText.value;
        scheduleRender();
      });
      extraLabel.append(extraText);

      const templates = element("div", "it-toolkit-vm-composer-templates");
      const templateControls = element("div", "it-toolkit-vm-composer-template-controls");
      const templateSelect = element("select", "it-toolkit-vm-composer-template-select");
      templateSelect.setAttribute("aria-label", "Chọn template tin nhắn");
      templateSelect.addEventListener("change", () => {
        state.vmComposerSelectedTemplateId = templateSelect.value;
        if (templateSelect.value) insertSelectedTemplate();
        else scheduleRender();
      });
      const saveTemplate = element("button", "it-toolkit-vm-composer-template-save", "Lưu");
      saveTemplate.type = "button";
      saveTemplate.addEventListener("click", saveCurrentTemplate);
      templateControls.append(templateSelect, saveTemplate);
      templates.append(templateControls);

      const tags = element("div", "it-toolkit-vm-composer-tags");
      tags.append(element("div", "it-toolkit-vm-composer-tag-buttons"));
      const footer = element("div", "it-toolkit-vm-composer-footer");
      const status = element("span", "it-toolkit-vm-composer-status");
      status.setAttribute("role", "status");
      const actions = element("div", "it-toolkit-vm-composer-actions");
      const copy = element("button", "it-toolkit-vm-composer-copy", "Sao chép");
      copy.type = "button";
      copy.addEventListener("click", copyVmComposer);
      actions.append(copy);
      footer.append(status, actions);
      dialog.append(header, vmLabel, extraLabel, templates, tags, footer);
      overlay.append(dialog);
      overlay.addEventListener("click", event => {
        if (event.target === overlay) closeVmComposer();
      });
      document.body.append(overlay);
    }
    overlay.classList.toggle("is-dark", state.vmComposerTheme === "dark");
    const vmText = overlay.querySelector(".it-toolkit-vm-composer-vm");
    const extraText = overlay.querySelector(".it-toolkit-vm-composer-extra");
    if (vmText && vmText.value !== state.vmComposerVmText) vmText.value = state.vmComposerVmText;
    if (extraText && extraText.value !== state.vmComposerExtraText) extraText.value = state.vmComposerExtraText;
    if (vmText) vmText.disabled = state.vmComposerLoading;
    if (extraText) extraText.disabled = state.vmComposerLoading;
    const templateSelect = overlay.querySelector(".it-toolkit-vm-composer-template-select");
    if (templateSelect) {
      const signature = state.vmComposerTemplates.map(item => `${item.id}:${item.name}`).join("|");
      if (templateSelect.dataset.signature !== signature) {
        templateSelect.replaceChildren();
        const placeholder = element(
          "option",
          "",
          state.vmComposerTemplates.length ? "-- Chọn template --" : "-- Chưa có template --",
        );
        placeholder.value = "";
        templateSelect.append(placeholder);
        for (const template of state.vmComposerTemplates) {
          const option = element("option", "", template.name);
          option.value = template.id;
          templateSelect.append(option);
        }
        templateSelect.dataset.signature = signature;
      }
      templateSelect.value = state.vmComposerSelectedTemplateId;
      templateSelect.disabled = state.vmComposerLoading || state.vmComposerTemplateBusy;
    }
    const saveTemplate = overlay.querySelector(".it-toolkit-vm-composer-template-save");
    if (saveTemplate) {
      saveTemplate.disabled = state.vmComposerLoading || state.vmComposerTemplateBusy || !state.vmComposerExtraText.trim();
      const label = state.vmComposerTemplateBusy ? "Đang lưu..." : "Lưu";
      if (saveTemplate.textContent !== label) saveTemplate.textContent = label;
    }
    const buttons = overlay.querySelector(".it-toolkit-vm-composer-tag-buttons");
    if (buttons) {
      const signature = state.vmComposerTagGroups.map(group => `${group.id}:${group.name}:${tagGroupText(group)}`).join("|");
      if (buttons.dataset.signature !== signature) {
        buttons.replaceChildren();
        for (const group of state.vmComposerTagGroups) {
          const button = element("button", "", group.name);
          button.type = "button";
          button.disabled = !tagGroupText(group);
          button.addEventListener("click", () => {
            if (addTagGroupToComposer(group)) flashAddedButton(button, group.name);
          });
          buttons.append(button);
        }
        if (!state.vmComposerTagGroups.length) buttons.append(element("small", "", "Chưa có lĩnh vực Tag Element."));
        buttons.dataset.signature = signature;
      }
    }
    const status = overlay.querySelector(".it-toolkit-vm-composer-status");
    if (status) {
      if (status.textContent !== state.vmComposerText) status.textContent = state.vmComposerText;
      status.className = `it-toolkit-vm-composer-status${state.vmComposerKind ? ` is-${state.vmComposerKind}` : ""}`;
    }
    const copy = overlay.querySelector(".it-toolkit-vm-composer-copy");
    if (copy) {
      copy.disabled = state.vmComposerLoading || state.vmComposerCopying || state.vmComposerTemplateBusy;
      const label = state.vmComposerCopying ? "Đang sao chép..." : "Sao chép";
      if (copy.textContent !== label) copy.textContent = label;
    }
  }

  function normalizedText(node) {
    return (node?.textContent ?? "").replace(/\s+/g, " ").trim().toLocaleLowerCase("vi-VN");
  }

  function monitorTotal(table, fallback) {
    const text = table.querySelector(".ui-paginator-current")?.textContent ?? "";
    const numbers = [...text.matchAll(/\d[\d.,]*/g)].map(match => Number(match[0].replace(/[.,]/g, ""))).filter(Number.isFinite);
    return numbers.length ? numbers[numbers.length - 1] : fallback;
  }

  function rowCellText(row, label) {
    const cell = [...row.querySelectorAll("td")].find(
      candidate => normalizedText(candidate.querySelector(".ui-column-title")) === label,
    );
    if (!cell) return "";
    const copy = cell.cloneNode(true);
    copy.querySelector(".ui-column-title")?.remove();
    return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
  }

  function ticketAssigneeText(row) {
    const value = rowCellText(row, "trách nhiệm");
    const normalized = value.replace(/\s+/g, " ").trim().toLocaleLowerCase("vi-VN");
    return ["cập nhật", "update", "chưa có", "chưa phân công", "chưa giao", "-", "--"].includes(normalized) ? "" : value;
  }

  function monitorSnapshot() {
    if (location.pathname === ticketListPath) {
      const table = document.querySelector("#frmDataTableTask\\:frmData\\:dt-task2");
      if (!table) return null;
      const items = [...table.querySelectorAll('a[href*="/crm/pages/ticket/detail.xhtml"]')].flatMap(anchor => {
        const url = new URL(anchor.href, location.href);
        const id = url.searchParams.get("id")?.trim();
        const row = anchor.closest("tr[data-ri]");
        const title = (anchor.textContent ?? "").replace(/\s+/g, " ").trim();
        if (!id || !row || !title) return [];
        const status = rowCellText(row, "trạng thái");
        const created = rowCellText(row, "ngày tạo");
        const assignee = ticketAssigneeText(row);
        return [
          {
            id,
            title: title.slice(0, 500),
            url: url.href,
            status: status.slice(0, 100),
            assignee: assignee.slice(0, 200),
            detail: [status, assignee, created].filter(Boolean).join(" · ").slice(0, 500),
          },
        ];
      });
      return { source: "ticket", items, total: monitorTotal(table, items.length) };
    }
    if (location.pathname === computingListPath && new URL(location.href).searchParams.get("status") === "2") {
      const table = document.querySelector("#j_idt71\\:modelList .ui-datatable");
      if (!table) return null;
      const statusFilter = document.querySelector('select[aria-label="Trạng thái"]');
      const errorFilterChip = [...document.querySelectorAll("#j_idt71\\:activeFilterChips .ui-chip-text")].some(
        node => normalizedText(node) === "trạng thái: triển khai lỗi",
      );
      if (statusFilter?.value !== "2" && !errorFilterChip) return null;
      const rows = [...table.querySelectorAll("tr[data-ri]")];
      const items = rows.flatMap(row => {
        const anchor = row.querySelector('a[href*="/computing-manager/manager/computing/computing_detail.xhtml"]');
        if (!anchor) return [];
        const url = new URL(anchor.href, location.href);
        const id = url.searchParams.get("id")?.trim();
        if (!id) return [];
        const nameNode = row.querySelector(".item-right");
        const directName = [...(nameNode?.childNodes ?? [])].find(
          node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
        );
        const title = directName?.textContent?.replace(/\s+/g, " ").trim() || id;
        const status = rowCellText(row, "trạng thái");
        if (normalizedText({ textContent: status }) !== "triển khai lỗi") return [];
        const ip = rowCellText(row, "ip");
        return [
          {
            id,
            title: title.slice(0, 500),
            url: url.href,
            status: status.slice(0, 100),
            detail: [id, status, ip].filter(Boolean).join(" · ").slice(0, 500),
          },
        ];
      });
      const total = items.length === rows.length ? monitorTotal(table, items.length) : items.length;
      return { source: "computingError", items, total };
    }
    return null;
  }

  function reportMonitorSnapshot() {
    const snapshot = monitorSnapshot();
    if (!snapshot || !monitorTabSelected(snapshot.source)) return;
    const signature = `${snapshot.source}|${snapshot.total}|${snapshot.items
      .map(item => `${item.id}:${item.status ?? ""}:${item.assignee ?? ""}`)
      .join(",")}`;
    if (signature === state.monitorSignature) return;
    state.monitorSignature = signature;
    sendMessage({ type: "toolkit:monitor-snapshot", snapshot }).catch(() => {});
  }

  function monitorSourceForPage() {
    if (location.pathname === ticketListPath) return "ticket";
    if (location.pathname === computingListPath && new URL(location.href).searchParams.get("status") === "2")
      return "computingError";
    return "";
  }

  function monitorTabSelected(source) {
    try {
      return sessionStorage.getItem(`${monitorSelectionPrefix}${source}`) === "1";
    } catch {
      return false;
    }
  }

  function setMonitorTabSelected(source, selected) {
    try {
      const key = `${monitorSelectionPrefix}${source}`;
      if (selected) sessionStorage.setItem(key, "1");
      else sessionStorage.removeItem(key);
    } catch {}
  }

  function fastMonitorEnabled(settings, source, seconds) {
    if (!settings?.enabled || !Number.isFinite(seconds) || seconds < 10 || seconds >= 30) return false;
    const sourceEnabled = source === "ticket" ? settings.ticketEnabled !== false : settings.computingErrorEnabled !== false;
    return sourceEnabled && monitorTabSelected(source);
  }

  async function monitorSettings() {
    // The service worker restricts chrome.storage.local to trusted contexts, so a
    // content script must ask for the settings instead of reading them directly.
    const response = await sendMessage({ type: "toolkit:get-monitor" }).catch(() => null);
    return response?.settings ?? null;
  }

  function monitorTitlePrefix(seconds) {
    const total = Math.max(0, Math.round(seconds));
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }

  function stripMonitorTitle() {
    document.title = document.title.replace(/^\d{2}:\d{2} · /, "");
  }

  function stopMonitorTitle() {
    window.clearInterval(monitorTitleTimer);
    monitorTitleTimer = 0;
    stripMonitorTitle();
  }

  async function updateMonitorTitle(source) {
    try {
      const response = await sendMessage({ type: "toolkit:monitor-countdown", source });
      const seconds = Number(response?.seconds);
      if (!Number.isFinite(seconds)) {
        stopMonitorTitle();
        return;
      }
      const base = document.title.replace(/^\d{2}:\d{2} · /, "");
      const prefix = monitorTitlePrefix(seconds);
      document.title = base ? `${prefix} · ${base}` : prefix;
    } catch {
      stopMonitorTitle();
    }
  }

  function startMonitorTitle(source) {
    stopMonitorTitle();
    monitorTitleTimer = window.setInterval(() => {
      void updateMonitorTitle(source);
    }, 1000);
    void updateMonitorTitle(source);
  }

  async function scheduleFastMonitorReload() {
    const source = monitorSourceForPage();
    if (!source) return;
    try {
      const settings = await monitorSettings();
      const seconds = Number(settings?.intervalSeconds);
      if (!fastMonitorEnabled(settings, source, seconds)) return;
      window.clearTimeout(monitorReloadTimer);
      monitorReloadTimer = window.setTimeout(() => {
        void monitorSettings()
          .then(current => {
            const currentSeconds = Number(current?.intervalSeconds);
            if (!stopped && fastMonitorEnabled(current, source, currentSeconds)) location.reload();
          })
          .catch(() => {});
      }, seconds * 1000);
    } catch {}
  }

  async function initializeMonitorSelection() {
    const source = monitorSourceForPage();
    if (!source) return;
    try {
      const response = await sendMessage({ type: "toolkit:monitor-get-tab-selection", source });
      setMonitorTabSelected(source, response?.selected === true);
    } catch {}
    if (!monitorTabSelected(source)) return;
    state.monitorSignature = "";
    startMonitorTitle(source);
    reportMonitorSnapshot();
    await scheduleFastMonitorReload();
  }

  function isVisible(node) {
    return (
      !node.hidden &&
      node.getAttribute("aria-hidden") !== "true" &&
      node.style.display !== "none" &&
      node.style.visibility !== "hidden"
    );
  }

  function otpLabelIn(dialog) {
    return (
      [...dialog.querySelectorAll("label, strong, span, div, p")].find(node => {
        if (node.classList.contains("it-toolkit-otp-label-row")) return false;
        const text = normalizedText(node);
        return text.length <= 80 && /^(?:nhập\s+)?mã\s+otp(?:\s|$|[^a-z0-9])/.test(text);
      }) ?? null
    );
  }

  function otpDialog() {
    const dialogs = [...document.querySelectorAll('[role="dialog"], .ui-dialog, .modal, .p-dialog')];
    return (
      dialogs.find(dialog => {
        if (!isVisible(dialog)) return false;
        return /(?:enable2fa|dlg.*2fa|2fa)/i.test(dialog.id || "") || Boolean(otpLabelIn(dialog));
      }) ?? null
    );
  }

  function otpInputIn(dialog, label) {
    const linked = label instanceof HTMLLabelElement && label.htmlFor ? document.getElementById(label.htmlFor) : null;
    if (linked instanceof HTMLInputElement) return linked;
    if (label) {
      let sibling = label.nextElementSibling;
      while (sibling) {
        const candidate = sibling instanceof HTMLInputElement ? sibling : sibling.querySelector("input");
        if (candidate instanceof HTMLInputElement) return candidate;
        sibling = sibling.nextElementSibling;
      }
    }
    const candidates = [...dialog.querySelectorAll('input:not([type="hidden"]):not([disabled])')];
    const marked = candidates.find(input =>
      /otp|one.?time|2fa|token|auth/i.test(`${input.id} ${input.name} ${input.autocomplete}`),
    );
    if (marked) return marked;
    const numeric = candidates.find(
      input =>
        input.autocomplete === "one-time-code" || input.inputMode === "numeric" || (input.maxLength >= 6 && input.maxLength <= 8),
    );
    if (numeric) return numeric;
    return label
      ? (candidates.find(input => Boolean(label.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING)) ?? null)
      : (candidates[0] ?? null);
  }

  function otpControl() {
    const detected = otpDialog();
    if (detected) {
      const label = otpLabelIn(detected);
      const input = otpInputIn(detected, label);
      if (input) return { label, input, dialog: detected };
    }
    // Older computing detail pages may render the dialog without an id/label match.
    if (location.pathname !== detailPath) return null;
    const label = [...document.querySelectorAll("label, strong, span, div")].find(node => normalizedText(node) === "nhập mã otp");
    if (!label) return null;
    const dialog = label.closest('[role="dialog"], .ui-dialog, .modal, .p-dialog') || label.parentElement?.parentElement;
    const input = dialog ? otpInputIn(dialog, label) : null;
    return input ? { label, input, dialog } : null;
  }

  function selectedOtpCode() {
    return state.otpCodes.find(item => item.id === state.otpSelectedId) ?? state.otpCodes[0] ?? null;
  }

  function fillOtpCode(item) {
    const control = otpControl();
    if (!control) throw new Error("Không tìm thấy ô nhập mã OTP.");
    setInputValue(control.input, item.code);
    control.input.focus();
    state.otpSelectedId = item.id;
    state.otpMenuOpen = false;
    state.otpText = "Đã điền mã OTP.";
    state.otpKind = "success";
    scheduleRender();
  }

  function removeOtpTool() {
    for (const root of document.querySelectorAll(".it-toolkit-otp-tools")) root.remove();
    for (const row of document.querySelectorAll(".it-toolkit-otp-input-row, .it-toolkit-otp-label-row")) {
      while (row.firstChild) row.parentElement?.insertBefore(row.firstChild, row);
      row.remove();
    }
    for (const anchor of document.querySelectorAll(".it-toolkit-otp-anchor")) {
      anchor.classList.remove("it-toolkit-otp-anchor");
    }
    for (const layout of document.querySelectorAll(".it-toolkit-otp-layout")) {
      layout.classList.remove("it-toolkit-otp-layout");
    }
    document.getElementById(otpMenuId)?.remove();
    window.clearTimeout(otpRefreshTimer);
    state.otpBusy = false;
    state.otpLoaded = false;
    state.otpCodes = [];
    state.otpSelectedId = "";
    state.otpMenuOpen = false;
    state.otpText = "";
    state.otpKind = "";
  }

  function otpToolsPlacement(control) {
    const input = control.input;
    // Keep framework input groups intact, but place the OTP action beside the
    // actual field rather than beside its label.
    const wrapped = input.closest(
      ".ui-inputgroup, .p-inputgroup, .ui-inputnumber, .p-inputnumber, " + ".ui-password, .p-password, .ui-inputotp, .p-inputotp",
    );
    const target = wrapped && control.dialog.contains(wrapped) ? wrapped : input;
    const parent = target.parentElement;
    return parent ? { parent, target } : null;
  }

  function positionOtpMenu(menu, anchor) {
    if (menu.hidden) return;
    const rect = anchor.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
    const margin = 8;
    const width = Math.max(120, Math.min(280, viewportWidth - margin * 2));
    const left = Math.min(Math.max(margin, rect.right - width), Math.max(margin, viewportWidth - width - margin));
    const spaceBelow = viewportHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openAbove = spaceBelow < 150 && spaceAbove > spaceBelow;
    const available = Math.max(80, (openAbove ? spaceAbove : spaceBelow) - 6);
    const maxHeight = Math.min(280, available);
    const styles = {
      width: `${Math.round(width)}px`,
      left: `${Math.round(left)}px`,
      maxHeight: `${Math.round(maxHeight)}px`,
      top: openAbove ? "auto" : `${Math.round(rect.bottom + 6)}px`,
      bottom: openAbove ? `${Math.round(viewportHeight - rect.top + 6)}px` : "auto",
    };
    for (const [name, value] of Object.entries(styles)) {
      if (menu.style[name] !== value) menu.style[name] = value;
    }
  }

  async function loadAuthenticatorCodes(openMenu = false) {
    if (!otpControl()) return null;
    if (state.otpBusy) return selectedOtpCode();
    state.otpBusy = true;
    state.otpText = "";
    state.otpKind = "working";
    scheduleRender();
    try {
      const response = await sendMessage({ type: "toolkit:get-authenticator-codes" });
      if (response?.error) throw new Error(response.error);
      const codes = Array.isArray(response?.codes)
        ? response.codes.filter(item => item && typeof item.code === "string" && /^\d{6,8}$/.test(item.code))
        : [];
      if (!codes.length) throw new Error("Chưa có mã Authenticator. Hãy thêm mã trong extension.");
      const longVan = codes.filter(item => /long\s*van|longvan/i.test(`${item.issuer ?? ""} ${item.label ?? ""}`));
      const selected = codes.find(item => item.id === state.otpSelectedId) || (longVan.length === 1 ? longVan[0] : codes[0]);
      state.otpCodes = codes;
      state.otpSelectedId = selected.id;
      state.otpLoaded = true;
      state.otpMenuOpen = openMenu;
      state.otpText = "";
      state.otpKind = "";
      window.clearTimeout(otpRefreshTimer);
      const remaining = Math.max(
        1,
        Math.min(...codes.map(item => (Number.isFinite(item.remaining) ? Math.max(1, item.remaining) : 30))),
      );
      otpRefreshTimer = window.setTimeout(
        () => {
          state.otpLoaded = false;
          if (otpControl()) void loadAuthenticatorCodes(state.otpMenuOpen);
        },
        remaining * 1000 + 150,
      );
      return selected;
    } catch (error) {
      state.otpLoaded = true;
      state.otpText = error instanceof Error ? error.message : String(error);
      state.otpKind = "error";
      return null;
    } finally {
      state.otpBusy = false;
      scheduleRender();
    }
  }

  async function pasteAuthenticatorCode() {
    const selected = await loadAuthenticatorCodes(false);
    if (selected) fillOtpCode(selected);
  }

  async function toggleAuthenticatorCodes() {
    if (state.otpBusy) return;
    if (state.otpMenuOpen) {
      state.otpMenuOpen = false;
      scheduleRender();
      return;
    }
    await loadAuthenticatorCodes(true);
  }

  function markContextMismatches(messages) {
    for (const node of document.querySelectorAll(".it-toolkit-context-mismatch")) {
      node.classList.remove("it-toolkit-context-mismatch");
    }
    if (!Array.isArray(messages) || !messages.length) return;
    const form = document.getElementById("frmMain");
    for (const labelText of ["Template", "Khu vực"]) {
      if (!messages.some(message => typeof message === "string" && message.startsWith(labelText))) continue;
      const normalized = labelText.toLocaleLowerCase("vi-VN");
      const label = [...(form?.querySelectorAll("label") ?? [])].find(
        node => (node.textContent ?? "").replace(/\*/g, "").replace(/\s+/g, " ").trim().toLocaleLowerCase("vi-VN") === normalized,
      );
      const field = label?.closest('.ui-g-12, [class*="p-col"]') || label?.parentElement;
      field?.classList.add("it-toolkit-context-mismatch");
    }
  }

  async function pasteConfig() {
    if (state.busy) return;
    state.busy = true;
    setStatus("Đang điền các mục đã bật theo thứ tự trong Cài đặt. Vui lòng không thao tác trên form...", "working");
    try {
      const response = await sendMessage({ type: "toolkit:paste-vm-config" });
      markContextMismatches(response?.mismatches);
      if (response?.error) {
        const completed =
          Array.isArray(response.applied) && response.applied.length ? `Đã điền ${response.applied.join(" → ")}. ` : "";
        const comparison =
          Array.isArray(response.mismatches) && response.mismatches.length
            ? ` Kiểm tra OS/Site: ${response.mismatches.join(" ")}`
            : "";
        throw new Error(`${completed}Dừng: ${response.error}${comparison}`);
      }
      if (Array.isArray(response?.mismatches) && response.mismatches.length) {
        const completed =
          Array.isArray(response.applied) && response.applied.length ? `Đã điền ${response.applied.join(" → ")}. ` : "";
        setStatus(`${completed}OS/Site không khớp: ${response.mismatches.join(" ")}`, "error");
        return;
      }
      const completed = Array.isArray(response?.applied) && response.applied.length ? response.applied.join(" → ") : "cấu hình";
      setStatus(`Đã điền ${completed}. Hãy kiểm tra lại trước khi tạo VM.`, "success");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error), "error");
    } finally {
      state.busy = false;
      scheduleRender();
    }
  }

  function passwordControl() {
    const form = document.getElementById("frmMain");
    const label = [...(form?.querySelectorAll("label") ?? [])].find(
      node => (node.textContent ?? "").replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase() === "password",
    );
    if (!label) return null;
    const container = label.closest('.ui-g-12, [class*="p-col"]') || label.parentElement;
    const linked = label.htmlFor ? document.getElementById(label.htmlFor) : null;
    const linkedPassword =
      linked instanceof HTMLInputElement && !linked.disabled && (linked.type === "password" || linked.type === "text");
    const input = linkedPassword
      ? linked
      : container?.querySelector('input[type="password"]:not([disabled]), input[type="text"]:not([disabled])');
    return input && container ? { input, container } : null;
  }

  function computingNameControl() {
    const form = document.getElementById("frmMain");
    const label = [...(form?.querySelectorAll("label") ?? [])].find(
      node => (node.textContent ?? "").replace(/\*/g, "").replace(/\s+/g, " ").trim().toLocaleLowerCase("vi-VN") === "tên",
    );
    const container = label?.closest('.ui-g-12, [class*="p-col"]') || label?.parentElement;
    const input = [...(container?.querySelectorAll('input[type="text"]:not([disabled])') ?? [])].find(
      node => node.id && !node.readOnly,
    );
    return input && container ? { input, container } : null;
  }

  function setInputValue(input, value, dispatchChange = true) {
    const prototype = input.ownerDocument.defaultView?.HTMLInputElement?.prototype;
    const setter = prototype && Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    if (setter) setter.call(input, value);
    else input.value = value;
    const EventClass = input.ownerDocument.defaultView?.Event ?? Event;
    input.dispatchEvent(new EventClass("input", { bubbles: true }));
    if (dispatchChange) input.dispatchEvent(new EventClass("change", { bubbles: true }));
  }

  async function pasteVmName() {
    if (state.vmNameBusy) return;
    state.vmNameBusy = true;
    state.vmNameText = "Đang lấy tên VM...";
    state.vmNameKind = "working";
    scheduleRender();
    try {
      const response = await sendMessage({ type: "toolkit:get-vm-config" });
      if (response?.error) throw new Error(response.error);
      state.config = response?.config ?? null;
      state.vmName = typeof response?.vmName === "string" ? response.vmName.trim() : "";
      const vmName = state.vmName;
      if (!vmName) throw new Error("Chưa có tên VM. Hãy bấm Sao chép thông số ở trang Dịch vụ trước.");
      const control = computingNameControl();
      if (!control) throw new Error("Không tìm thấy ô Tên của computing.");
      setInputValue(control.input, vmName, false);
      state.vmNameText = `Đã điền: ${vmName}`;
      state.vmNameKind = "success";
    } catch (error) {
      state.vmNameText = error instanceof Error ? error.message : String(error);
      state.vmNameKind = "error";
    } finally {
      state.vmNameBusy = false;
      scheduleRender();
    }
  }

  async function pasteAdvancedVmInfo() {
    if (state.busy || state.vmNameBusy) return;
    setStatus("Đang chọn Full clone rồi điền tên VM và cấu hình đã sao chép...", "working");
    await pasteConfig();
  }

  function renderVmNameTool() {
    const control = computingNameControl();
    if (!control) return;
    let root = control.container.querySelector(":scope > .it-toolkit-vm-name-tools");
    if (!root) {
      root = element("div", "it-toolkit-vm-name-tools");
      const button = element("button", "it-toolkit-vm-name-button", "Dán tên VM");
      button.type = "button";
      button.title = "Điền tên chủ sở hữu (không dấu, chữ thường) và mã dịch vụ vào ô Tên";
      button.addEventListener("click", pasteVmName);
      root.append(button, element("span", "it-toolkit-vm-name-status"));
      control.input.after(root);
    }
    const button = root.querySelector(".it-toolkit-vm-name-button");
    const status = root.querySelector(".it-toolkit-vm-name-status");
    if (button) button.disabled = state.vmNameBusy;
    if (status) {
      if (status.textContent !== state.vmNameText) status.textContent = state.vmNameText;
      status.classList.remove("is-success", "is-error", "is-working");
      if (state.vmNameKind) status.classList.add(`is-${state.vmNameKind}`);
      status.hidden = !state.vmNameText;
    }
  }

  function normalizePasswordOptions(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return { ...defaultPasswordOptions };
    return {
      length:
        Number.isSafeInteger(value.length) && value.length >= 4 && value.length <= 128
          ? value.length
          : defaultPasswordOptions.length,
      specialCount:
        Number.isSafeInteger(value.specialCount) && value.specialCount >= 1 && value.specialCount <= 128
          ? value.specialCount
          : defaultPasswordOptions.specialCount,
      numbers: typeof value.numbers === "boolean" ? value.numbers : defaultPasswordOptions.numbers,
      lowercase: typeof value.lowercase === "boolean" ? value.lowercase : defaultPasswordOptions.lowercase,
      uppercase: typeof value.uppercase === "boolean" ? value.uppercase : defaultPasswordOptions.uppercase,
      special: typeof value.special === "boolean" ? value.special : defaultPasswordOptions.special,
      excludeEnabled: typeof value.excludeEnabled === "boolean" ? value.excludeEnabled : defaultPasswordOptions.excludeEnabled,
      excludeChars: typeof value.excludeChars === "string" ? value.excludeChars.slice(0, 256) : "",
    };
  }

  async function loadPasswordOptions() {
    if (state.passwordOptionsLoading) return;
    state.passwordOptionsLoading = true;
    try {
      const response = await sendMessage({ type: "toolkit:get-password-options" });
      if (response?.error) throw new Error(response.error);
      state.passwordOptions = normalizePasswordOptions(response?.options);
      state.passwordOptionsDraft = { ...state.passwordOptions };
      state.passwordOptionsNotice = "";
    } catch (error) {
      setPasswordStatus(error instanceof Error ? error.message : String(error), "error");
    } finally {
      state.passwordOptionsLoading = false;
      scheduleRender();
    }
  }

  function updatePasswordOptionsDraft(options) {
    state.passwordOptionsDraft = normalizePasswordOptions(options);
    state.passwordOptionsNotice = "";
    scheduleRender();
  }

  async function savePasswordOptions() {
    if (state.passwordOptionsSaving) return;
    state.passwordOptionsSaving = true;
    state.passwordOptionsNotice = "";
    scheduleRender();
    const options = normalizePasswordOptions(state.passwordOptionsDraft || state.passwordOptions || defaultPasswordOptions);
    try {
      const response = await sendMessage({
        type: "toolkit:set-password-options",
        options,
      });
      if (response?.error) throw new Error(response.error);
      state.passwordOptions = normalizePasswordOptions(response?.options);
      state.passwordOptionsDraft = { ...state.passwordOptions };
      state.passwordOptionsNotice = "";
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      state.passwordOptionsNotice = `Không thể lưu: ${message}`;
    } finally {
      state.passwordOptionsSaving = false;
      scheduleRender();
    }
  }

  function closePasswordOptions() {
    if (!state.passwordOptionsExpanded) return;
    state.passwordOptionsExpanded = false;
    scheduleRender();
  }

  function handlePasswordOptionsOutside(event) {
    if (!state.passwordOptionsExpanded) return;
    const root = document.querySelector(".it-toolkit-password-tools");
    const panel = document.getElementById("it-toolkit-password-options-popover");
    if (event.target instanceof Node && !root?.contains(event.target) && !panel?.contains(event.target)) {
      closePasswordOptions();
    }
  }

  function handlePasswordOptionsKey(event) {
    if (event.key !== "Escape") return;
    closePasswordOptions();
    if (state.vmComposerOpen) closeVmComposer();
  }

  async function copyGeneratedPassword() {
    if (!state.passwordValue) return;
    try {
      await navigator.clipboard.writeText(state.passwordValue);
      state.passwordCopied = true;
      scheduleRender();
    } catch {
      setPasswordStatus(`Không thể sao chép. Pass: ${state.passwordValue}`, "error");
    }
  }

  async function generateQuickPassword() {
    if (state.passwordBusy) return;
    state.passwordBusy = true;
    state.passwordValue = "";
    state.passwordCopied = false;
    setPasswordStatus("Đang tạo mật khẩu...", "working");
    try {
      const response = await sendMessage({ type: "toolkit:generate-password" });
      if (response?.error) throw new Error(response.error);
      if (typeof response?.password !== "string" || !response.password) {
        throw new Error("Extension không trả về mật khẩu hợp lệ.");
      }
      state.passwordOptions = normalizePasswordOptions(response.options);
      const control = passwordControl();
      if (!control) throw new Error("Không còn tìm thấy ô Password trên form.");
      setInputValue(control.input, response.password);
      state.passwordValue = response.password;
      setPasswordStatus(`Đã tạo pass: ${response.password}`, "success");
    } catch (error) {
      setPasswordStatus(error instanceof Error ? error.message : String(error), "error");
    } finally {
      state.passwordBusy = false;
      scheduleRender();
    }
  }

  function applyStatus(root, suppliedStatus) {
    const status = suppliedStatus || root.querySelector(".it-toolkit-portal-status");
    const button = root.querySelector(".it-toolkit-portal-button");
    if (status) {
      if (status.textContent !== state.text) status.textContent = state.text;
      status.classList.remove("is-success", "is-error", "is-working");
      if (state.kind) status.classList.add(`is-${state.kind}`);
      status.hidden = !state.text;
    }
    if (button) button.disabled = state.busy;
  }

  function resourceSummaryText(prefix, cpu, ram, disk) {
    const parts = [];
    if (cpu) parts.push(`${cpu} core`);
    if (ram) parts.push(`${ram} gb ram`);
    if (disk) parts.push(`${disk} gb disk`);
    if (!parts.length) return "";
    return `${prefix}: ${parts.join(", ")}`;
  }

  function serviceResourceValues() {
    const table = document.getElementById("frm-info-service:componentInfoService:resourceBare_data");
    const values = { cpu: "", ram: "", disk: "" };
    if (!table) return values;
    for (const row of table.querySelectorAll("tr, :scope > tr")) {
      const cells = row.querySelectorAll(":scope > td");
      if (cells.length < 2) continue;
      const name = cells[0].querySelector(".ui-cell-editor-output");
      const value = cells[1].querySelector(".ui-cell-editor-output");
      const code = (name?.querySelector("span")?.textContent ?? "").trim().toUpperCase();
      const text = (value?.textContent ?? "").replace(/\s+/g, " ").trim();
      if (!code || !text) continue;
      if (/^#(?:CORE|CPU)$/.test(code)) {
        const match = text.match(/^(\d+)\s*(?:Core|CPU|vCPU)$/i);
        if (match) values.cpu = match[1];
      } else if (code === "#RAM") {
        const match = text.match(/^(\d+)\s*GB$/i);
        if (match) values.ram = match[1];
      } else if (/^#(?:[A-Z0-9]+_)*STORAGE$/.test(code)) {
        const match = text.match(/^(\d+)\s*GB$/i);
        if (match) values.disk = match[1];
      }
    }
    return values;
  }

  function serviceResourceSummary() {
    const values = serviceResourceValues();
    return resourceSummaryText("dv", values.cpu, values.ram, values.disk);
  }

  function computingResourceSummary() {
    let cpu = "";
    let ram = "";
    let disk = "";
    for (const div of document.querySelectorAll("#frmMain div")) {
      const text = (div.textContent ?? "").replace(/\s+/g, " ").trim();
      if (/^CPU:/i.test(text) && !cpu) {
        const match = text.match(/(\d+(?:[.,]\d+)?)\s*core/i);
        if (match) cpu = match[1].replace(",", ".");
      }
      if (/^RAM:/i.test(text) && !ram) {
        const match = text.match(/(\d+(?:[.,]\d+)?)\s*(GB|MB)/i);
        if (match) {
          const amount = Number(match[1].replace(",", "."));
          ram = String(Math.round(match[2].toUpperCase() === "MB" ? amount / 1024 : amount));
        }
      }
    }
    let total = 0;
    let hasDisk = false;
    for (const label of document.querySelectorAll("#frmMain span.FontBold")) {
      const name = (label.textContent ?? "").replace(/\s+/g, " ").trim();
      if (!/^DISK\d+\s*:/i.test(name)) continue;
      const match = (label.parentElement?.textContent ?? "").match(/DISK\d+\s*:\s*(\d+(?:[.,]\d+)?)\s*(GB|TB)/i);
      if (!match) continue;
      const amount = Number(match[1].replace(",", "."));
      total += match[2].toUpperCase() === "TB" ? amount * 1024 : amount;
      hasDisk = true;
    }
    if (hasDisk) disk = String(Math.round(total));
    return resourceSummaryText(" -> computing", cpu, ram, disk);
  }

  function setResourceCopyStatus(text, kind) {
    if (location.pathname === servicePath) {
      setStatus(text, kind);
      return;
    }
    state.vmInfoText = text;
    state.vmInfoKind = kind;
    scheduleRender();
  }

  async function copyResourceSummary() {
    const text = location.pathname === servicePath ? serviceResourceSummary() : computingResourceSummary();
    if (!text) {
      setResourceCopyStatus("Không đọc được CPU, RAM hoặc Disk trên trang này.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setResourceCopyStatus(`Đã sao chép: ${text}`, "success");
    } catch (error) {
      setResourceCopyStatus(error instanceof Error ? error.message : String(error), "error");
    }
  }

  function parseComputingResourceCell(text) {
    const cpuMatch = text.match(/(\d+)\s*CORE/i);
    const ramMB = text.match(/(\d+)\s*MB/i);
    const ramGB = text.match(/(\d+)\s*GB/i);
    const disks = [...text.matchAll(/(\d+)\s*G(?:B)?(?![A-Za-z])/gi)];
    const disk = disks.length ? disks[disks.length - 1][1] : "";
    return {
      cpu: cpuMatch ? cpuMatch[1] : "",
      ram: ramMB ? String(Math.round(Number(ramMB[1]) / 1024)) : ramGB ? ramGB[1] : "",
      disk,
    };
  }

  /** Reads the Computing table shown on the Service detail page. */
  function servicePageComputingRows() {
    const table = [...document.querySelectorAll("table")].find((candidate) => {
      const heads = [...candidate.querySelectorAll("thead th")].map((head) => normalizedText(head));
      return heads.includes("tài nguyên") && heads.includes("power state");
    });
    if (!table) return [];
    const heads = [...table.querySelectorAll("thead th")].map((head) => normalizedText(head));
    const resourceIndex = heads.indexOf("tài nguyên");
    const rows = [];
    for (const row of table.querySelectorAll("tbody tr")) {
      const cells = row.querySelectorAll(":scope > td");
      if (!cells.length) continue;
      const resourceText = (cells[resourceIndex >= 0 ? resourceIndex : 2]?.textContent ?? "")
        .replace(/\s+/g, " ").trim();
      if (!/core/i.test(resourceText)) continue;
      const name = (cells[0]?.querySelector("a")?.textContent ?? cells[0]?.textContent ?? "")
        .replace(/\s+/g, " ").trim();
      const resources = parseComputingResourceCell(resourceText);
      if (!resources.cpu && !resources.ram && !resources.disk) continue;
      rows.push({ name, resources });
    }
    return rows;
  }

  function copyIcon() {
    const namespace = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(namespace, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "13");
    svg.setAttribute("height", "13");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const rect = document.createElementNS(namespace, "rect");
    rect.setAttribute("x", "9");
    rect.setAttribute("y", "9");
    rect.setAttribute("width", "12");
    rect.setAttribute("height", "12");
    rect.setAttribute("rx", "2");
    const path = document.createElementNS(namespace, "path");
    path.setAttribute("d", "M5 15V5a2 2 0 0 1 2-2h10");
    svg.append(rect, path);
    return svg;
  }

  function resourceFieldState(expected, actual) {
    if (!expected || !actual) return "unknown";
    return expected === actual ? "match" : "mismatch";
  }

  // Difference between the service package and the VM. A positive result means
  // the package asks for more than the VM has (missing), negative means the VM
  // has more than the package (excess).
  function resourceDeltaText(packageValues, resources) {
    const compare = (label, expected, actual) => {
      if (!expected || !actual) return "";
      const difference = Number(expected) - Number(actual);
      if (!Number.isFinite(difference) || difference === 0) return "";
      return `${difference > 0 ? "Thiếu" : "Dư"} ${Math.abs(difference)} ${label}`;
    };
    return [
      compare("core", packageValues.cpu, resources.cpu),
      compare("gb ram", packageValues.ram, resources.ram),
      compare("gb disk", packageValues.disk, resources.disk),
    ].filter(Boolean).join(", ");
  }

  function renderServiceComparison(packageValues, rows) {
    removeResourceComparison();
    const results = rows.map((row) => ({
      row,
      fields: [
        { label: "CPU", state: resourceFieldState(packageValues.cpu, row.resources.cpu) },
        { label: "RAM", state: resourceFieldState(packageValues.ram, row.resources.ram) },
        { label: "Storage", state: resourceFieldState(packageValues.disk, row.resources.disk) },
      ],
    }));
    const mismatchCount = results.reduce(
      (total, item) => total + item.fields.filter((field) => field.state === "mismatch").length, 0);
    const matchCount = results.reduce(
      (total, item) => total + item.fields.filter((field) => field.state === "match").length, 0);
    const card = element("div", "it-toolkit-resource-comparison is-popup");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-label", "So sánh tài nguyên Dịch vụ với Computing");
    const header = element("div", "it-toolkit-resource-comparison-header");
    const title = element("div");
    title.append(element("strong", "", "So sánh tài nguyên"));
    title.append(element("small", "",
      resourceSummaryText("dv", packageValues.cpu, packageValues.ram, packageValues.disk)));
    // The header pill used to count matches/mismatches. Show what is actually
    // missing or excessive instead, e.g. "Dư 1 core".
    const deltaSummary = [...new Set(results
      .map((item) => resourceDeltaText(packageValues, item.row.resources))
      .filter(Boolean))]
      .join(" · ");
    const summary = element("span", `it-toolkit-compare-summary ${deltaSummary ? "is-warn" : "is-ok"}`,
      deltaSummary || "Khớp");
    const close = element("button", "it-toolkit-resource-comparison-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Đóng so sánh tài nguyên");
    close.addEventListener("click", removeResourceComparison);
    header.append(title, summary, close);
    card.append(header);
    if (!results.length) {
      card.append(element("div", "it-toolkit-compare-warning",
        "Không tìm thấy Computing nào trong bảng. Hãy mở tab Computing của dịch vụ rồi thử lại."));
      resourceComparisonPopup(card);
      return;
    }
    const list = element("div", "it-toolkit-compare-rows");
    for (const item of results) {
      const different = item.fields.filter((field) => field.state === "mismatch");
      const state = different.length ? "mismatch" : "match";
      const row = element("div", `it-toolkit-compare-row is-${state} is-combined`);
      const label = element("div", "it-toolkit-compare-label");
      label.append(element("strong", "", item.row.name || "Computing"));
      const delta = resourceDeltaText(packageValues, item.row.resources);
      label.append(element("small", "", different.length
        ? delta || `Lệch: ${different.map((field) => field.label).join(", ")}`
        : "Khớp toàn bộ"));
      const dvLine = resourceSummaryText("dv", packageValues.cpu, packageValues.ram, packageValues.disk);
      const computingLine = resourceSummaryText(
        "computing", item.row.resources.cpu, item.row.resources.ram, item.row.resources.disk);
      const combined = `${dvLine} -> ${computingLine}`;
      const line = element("div", "it-toolkit-compare-line");
      line.append(element("span", "", combined));
      const copy = element("button", "it-toolkit-compare-copy");
      copy.type = "button";
      copy.title = "Sao chép nhanh dòng so sánh";
      copy.setAttribute("aria-label", "Sao chép nhanh dòng so sánh");
      copy.append(copyIcon());
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(combined);
          copy.replaceChildren("✓");
          copy.classList.add("is-copied");
        } catch {
          copy.replaceChildren("!");
          copy.classList.add("is-error");
        }
        window.setTimeout(() => {
          copy.classList.remove("is-copied", "is-error");
          copy.replaceChildren(copyIcon());
        }, 1600);
      });
      row.append(label, line, copy,
        element("span", `it-toolkit-compare-state is-${state}`, different.length ? "Lệch" : "Khớp"));
      list.append(row);
    }
    card.append(list);
    resourceComparisonPopup(card);
  }

  async function compareServiceResources(event) {
    const button = event?.currentTarget;
    if (button) {
      button.disabled = true;
      button.textContent = "Đang so sánh...";
    }
    try {
      const values = serviceResourceValues();
      if (!values.cpu && !values.ram && !values.disk) {
        throw new Error("Không đọc được CORE, RAM hoặc STORAGE ở Nhóm thuộc tính của dịch vụ.");
      }
      renderServiceComparison(values, servicePageComputingRows());
    } catch (error) {
      renderResourceComparisonError(error instanceof Error ? error.message : String(error));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = "So sánh tài nguyên";
      }
    }
  }

  function renderService() {
    const table = document.getElementById("frm-info-service:componentInfoService:resourceBare_data");
    const panel = table?.closest(".ui-panel");
    const actions = panel?.querySelector(".ui-panel-titlebar .ui-panel-actions");
    if (panel && actions) {
      document.querySelector(".it-toolkit-service-topbar")?.remove();
      // "Copy tài nguyên" was removed by request; the config copy button below is
      // still required to paste the service package on the Create computing page.
      for (const stale of actions.querySelectorAll(".it-toolkit-portal-tools .it-toolkit-resource-copy-button")) {
        stale.remove();
      }
      let root = actions.querySelector(".it-toolkit-portal-tools");
      if (!root) {
        root = element("div", "it-toolkit-portal-tools");
        actions.prepend(root);
      }
      if (!root.querySelector(".it-toolkit-config-copy-button")) {
        const copyConfigButton = element("button", "it-toolkit-portal-button it-toolkit-config-copy-button", "Sao chép thông số");
        copyConfigButton.type = "button";
        copyConfigButton.title = "Sao chép thông số dịch vụ để dán vào trang Tạo computing";
        copyConfigButton.addEventListener("click", copyConfig);
        root.prepend(copyConfigButton);
      }
      let status = panel.querySelector(":scope > .it-toolkit-service-status");
      if (!status) {
        status = element("div", "it-toolkit-portal-status it-toolkit-service-status");
        panel.querySelector(":scope > .ui-panel-titlebar")?.after(status);
      }
      applyStatus(root, status);
    }
    const deploy = [...document.querySelectorAll("button")]
      .find((button) => normalizedText(button) === "triển khai");
    if (deploy) {
      let compare = document.querySelector(".it-toolkit-service-compare-button");
      if (!compare) {
        compare = element("button", "it-toolkit-portal-button it-toolkit-service-compare-button", "So sánh tài nguyên");
        compare.type = "button";
        compare.title = "So sánh tài nguyên gói dịch vụ với cấu hình Computing của dịch vụ";
        compare.addEventListener("click", compareServiceResources);
      }
      // Keep the compare action on the left side of the Computing header.
      if (compare.nextElementSibling !== deploy) deploy.insertAdjacentElement("beforebegin", compare);
    }
  }

  function resourceFieldset() {
    return [...document.querySelectorAll("#frmMain fieldset")].find(
      field => field.querySelector("legend")?.textContent?.trim() === "Tài nguyên",
    );
  }

  function createPasswordOptionsPanel() {
    const existing = document.getElementById("it-toolkit-password-options-popover");
    if (existing) return existing;
    const panel = element("div", "it-toolkit-password-options");
    panel.id = "it-toolkit-password-options-popover";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Tùy chọn tạo mật khẩu");
    const panelHeader = element("div", "it-toolkit-password-options-header");
    panelHeader.append(element("strong", "", "Tùy chọn tạo mật khẩu"));
    const closeButton = element("button", "it-toolkit-password-options-close", "×");
    closeButton.type = "button";
    closeButton.title = "Đóng tùy chọn";
    closeButton.setAttribute("aria-label", "Đóng tùy chọn mật khẩu");
    closeButton.addEventListener("click", closePasswordOptions);
    panelHeader.append(closeButton);
    const checks = element("div", "it-toolkit-password-checks");
    for (const [key, text] of [
      ["numbers", "Số"],
      ["lowercase", "Chữ thường"],
      ["uppercase", "Chữ hoa"],
      ["special", "Ký tự đặc biệt"],
    ]) {
      const label = element("label");
      const input = element("input");
      input.type = "checkbox";
      input.dataset.option = key;
      input.addEventListener("change", () =>
        updatePasswordOptionsDraft({
          ...(state.passwordOptionsDraft || state.passwordOptions || defaultPasswordOptions),
          [key]: input.checked,
        }),
      );
      label.append(input, document.createTextNode(` ${text}`));
      checks.append(label);
    }

    const lengthLabel = element("label", "it-toolkit-password-length");
    lengthLabel.append(document.createTextNode("Độ dài "));
    const lengthInput = element("input");
    lengthInput.type = "number";
    lengthInput.min = "4";
    lengthInput.max = "128";
    lengthInput.dataset.option = "length";
    lengthInput.addEventListener("change", () =>
      updatePasswordOptionsDraft({
        ...(state.passwordOptionsDraft || state.passwordOptions || defaultPasswordOptions),
        length: Number(lengthInput.value),
      }),
    );
    lengthLabel.append(lengthInput);

    const specialCountLabel = element("label", "it-toolkit-password-length it-toolkit-password-special-count");
    specialCountLabel.append(document.createTextNode("Số ký tự đặc biệt "));
    const specialCountInput = element("input");
    specialCountInput.type = "number";
    specialCountInput.min = "1";
    specialCountInput.max = "128";
    specialCountInput.dataset.option = "specialCount";
    specialCountInput.addEventListener("change", () =>
      updatePasswordOptionsDraft({
        ...(state.passwordOptionsDraft || state.passwordOptions || defaultPasswordOptions),
        specialCount: Number(specialCountInput.value),
      }),
    );
    specialCountLabel.append(specialCountInput);

    const excludeRow = element("div", "it-toolkit-password-exclude");
    const excludeLabel = element("label");
    const excludeEnabled = element("input");
    excludeEnabled.type = "checkbox";
    excludeEnabled.dataset.option = "excludeEnabled";
    excludeEnabled.addEventListener("change", () =>
      updatePasswordOptionsDraft({
        ...(state.passwordOptionsDraft || state.passwordOptions || defaultPasswordOptions),
        excludeEnabled: excludeEnabled.checked,
      }),
    );
    excludeLabel.append(excludeEnabled, document.createTextNode(" Loại trừ ký tự"));
    const excludeChars = element("input");
    excludeChars.type = "text";
    excludeChars.maxLength = 256;
    excludeChars.placeholder = "Ví dụ: 0O1Il";
    excludeChars.setAttribute("aria-label", "Ký tự loại trừ");
    excludeChars.dataset.option = "excludeChars";
    excludeChars.addEventListener("input", () =>
      updatePasswordOptionsDraft({
        ...(state.passwordOptionsDraft || state.passwordOptions || defaultPasswordOptions),
        excludeChars: excludeChars.value,
      }),
    );
    excludeRow.append(excludeLabel, excludeChars);
    const footer = element("div", "it-toolkit-password-options-footer");
    footer.append(element("span", "it-toolkit-password-options-notice"));
    const saveButton = element("button", "it-toolkit-password-options-save", "Lưu");
    saveButton.type = "button";
    saveButton.addEventListener("click", savePasswordOptions);
    footer.append(saveButton);
    panel.append(panelHeader, checks, lengthLabel, specialCountLabel, excludeRow, footer);
    document.body.append(panel);
    return panel;
  }

  function positionPasswordOptions(panel, anchor) {
    const margin = 14;
    const gap = 8;
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(390, Math.max(0, window.innerWidth - margin * 2));
    let left = rect.right - width;
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
    const top = rect.top - panel.offsetHeight - gap;
    panel.style.width = `${width}px`;
    panel.style.left = `${left}px`;
    panel.style.top = `${Math.max(margin, top)}px`;
  }

  function renderPasswordTool() {
    const control = passwordControl();
    if (!control) return;
    let root = control.container.parentElement?.querySelector(":scope > .it-toolkit-password-tools");
    if (!root) {
      root = element("div", "it-toolkit-password-tools");
      const gridClasses = [...control.container.classList].filter(name =>
        /^(?:ui-g-\d+|ui-md-\d+|p-col(?:-\d+)?|p-md-\d+)$/.test(name),
      );
      root.classList.add(...gridClasses);
      const actions = element("div", "it-toolkit-password-actions");
      const button = element("button", "it-toolkit-portal-button it-toolkit-password-button", "Tạo mật khẩu");
      button.type = "button";
      button.title = "Dùng các tùy chọn tạo mật khẩu đã lưu trong extension";
      button.addEventListener("click", generateQuickPassword);
      const optionsButton = element("button", "it-toolkit-password-options-button", "Tùy chọn");
      optionsButton.type = "button";
      optionsButton.setAttribute("aria-controls", "it-toolkit-password-options-popover");
      optionsButton.addEventListener("click", () => {
        if (state.passwordOptionsExpanded) closePasswordOptions();
        else {
          state.passwordOptionsExpanded = true;
          void loadPasswordOptions();
          scheduleRender();
        }
      });
      actions.append(button, optionsButton);
      const status = element("div", "it-toolkit-portal-status it-toolkit-password-status");
      status.append(element("span", "it-toolkit-password-status-text"));
      const copyButton = element("button", "it-toolkit-password-copy", "Copy");
      copyButton.type = "button";
      copyButton.title = "Sao chép mật khẩu";
      copyButton.setAttribute("aria-label", "Sao chép mật khẩu vừa tạo");
      copyButton.addEventListener("click", copyGeneratedPassword);
      status.append(copyButton);
      root.append(actions, status);
      control.container.after(root);
    }
    const panel = createPasswordOptionsPanel();
    const button = root.querySelector(".it-toolkit-password-button");
    const optionsButton = root.querySelector(".it-toolkit-password-options-button");
    const status = root.querySelector(".it-toolkit-password-status");
    if (button) {
      button.disabled = state.passwordBusy;
      const label = state.passwordBusy ? "Đang tạo..." : "Tạo mật khẩu";
      if (button.textContent !== label) button.textContent = label;
    }
    if (optionsButton) {
      optionsButton.disabled = state.passwordOptionsLoading;
      if (optionsButton.textContent !== "Tùy chọn") optionsButton.textContent = "Tùy chọn";
      optionsButton.classList.toggle("is-open", state.passwordOptionsExpanded);
      optionsButton.setAttribute("aria-expanded", String(state.passwordOptionsExpanded));
    }
    if (panel) {
      panel.hidden = !state.passwordOptionsExpanded;
      const options = state.passwordOptionsDraft || state.passwordOptions || defaultPasswordOptions;
      for (const key of ["numbers", "lowercase", "uppercase", "special", "excludeEnabled"]) {
        const input = panel.querySelector(`[data-option="${key}"]`);
        if (input) input.checked = options[key];
      }
      const length = panel.querySelector('[data-option="length"]');
      if (length && length.value !== String(options.length)) length.value = String(options.length);
      const specialCount = panel.querySelector('[data-option="specialCount"]');
      if (specialCount && specialCount.value !== String(options.specialCount)) specialCount.value = String(options.specialCount);
      const specialCountLabel = panel.querySelector(".it-toolkit-password-special-count");
      if (specialCountLabel) specialCountLabel.hidden = !options.special;
      const excludeChars = panel.querySelector('[data-option="excludeChars"]');
      if (excludeChars) {
        if (excludeChars.value !== options.excludeChars) excludeChars.value = options.excludeChars;
        excludeChars.hidden = !options.excludeEnabled;
      }
      const saveButton = panel.querySelector(".it-toolkit-password-options-save");
      if (saveButton) saveButton.disabled = state.passwordOptionsSaving || state.passwordOptionsLoading;
      const notice = panel.querySelector(".it-toolkit-password-options-notice");
      if (notice && notice.textContent !== state.passwordOptionsNotice) {
        notice.textContent = state.passwordOptionsNotice;
      }
      if (state.passwordOptionsExpanded && optionsButton) positionPasswordOptions(panel, optionsButton);
    }
    if (status) {
      const statusText = status.querySelector(".it-toolkit-password-status-text");
      if (statusText && statusText.textContent !== state.passwordText) statusText.textContent = state.passwordText;
      const copyButton = status.querySelector(".it-toolkit-password-copy");
      if (copyButton) {
        const copyLabel = state.passwordCopied ? "Đã chép" : "Copy";
        if (copyButton.textContent !== copyLabel) copyButton.textContent = copyLabel;
        copyButton.hidden = !state.passwordValue;
      }
      status.classList.remove("is-success", "is-error", "is-working");
      if (state.passwordKind) status.classList.add(`is-${state.passwordKind}`);
      status.hidden = !state.passwordText;
    }
  }

  function renderCreate() {
    renderPasswordTool();
    if (location.pathname === createPlusPath) {
      const form = document.getElementById("frmMain");
      const heading = [...(form?.querySelectorAll("h5") ?? [])].find(
        node => (node.textContent ?? "").replace(/\s+/g, " ").trim().toLocaleLowerCase("vi-VN") === "thông tin cơ bản",
      );
      if (!heading) return;
      let header = heading.parentElement?.classList.contains("it-toolkit-plus-header") ? heading.parentElement : null;
      if (!header) {
        const host = heading.parentElement;
        if (!host) return;
        header = element("div", "it-toolkit-plus-header");
        heading.before(header);
        header.append(heading);
      }
      heading.classList.add("it-toolkit-plus-heading");
      let root = header.querySelector(":scope > .it-toolkit-plus-tools");
      if (!root) {
        root = element("div", "it-toolkit-portal-tools it-toolkit-plus-tools");
        const button = element("button", "it-toolkit-portal-button", "Dán thông tin VM");
        button.type = "button";
        button.addEventListener("click", pasteAdvancedVmInfo);
        root.append(button, element("div", "it-toolkit-portal-status"));
        header.append(root);
      }
      applyStatus(root);
      const button = root.querySelector(".it-toolkit-portal-button");
      if (button) button.disabled = state.busy || state.vmNameBusy;
      return;
    }
    renderVmNameTool();
    const fieldset = resourceFieldset();
    const content = fieldset?.querySelector(".ui-fieldset-content");
    if (!fieldset || !content) return;
    let root = content.querySelector(":scope > .it-toolkit-portal-tools");
    if (!root) {
      root = element("div", "it-toolkit-portal-tools it-toolkit-create-tools");
      const summary = element(
        "div",
        "it-toolkit-config-summary",
        state.config
          ? `Cấu hình đã sao chép: ${configText(state.config)}`
          : "Chưa có cấu hình. Hãy sao chép tại Nhóm thuộc tính của trang Dịch vụ.",
      );
      const button = element("button", "it-toolkit-portal-button", "Dán cấu hình đã sao chép");
      button.type = "button";
      button.addEventListener("click", pasteConfig);
      root.append(summary, button, element("div", "it-toolkit-portal-status"));
      content.prepend(root);
    }
    const summary = root.querySelector(".it-toolkit-config-summary");
    const summaryText = state.config
      ? `Cấu hình đã sao chép: ${configText(state.config)}`
      : "Chưa có cấu hình. Hãy sao chép tại Nhóm thuộc tính của trang Dịch vụ.";
    if (summary && summary.textContent !== summaryText) summary.textContent = summaryText;
    applyStatus(root);
  }

  function resourceHeadingNode() {
    return [...document.querySelectorAll("#frmMain .mb-1")].find(node => normalizedText(node).startsWith("tài nguyên")) ?? null;
  }

  function removeResourceComparison() {
    document.querySelector(".it-toolkit-resource-compare-overlay")?.remove();
    document.querySelector(".it-toolkit-resource-comparison")?.remove();
  }

  function resourceComparisonPopup(content) {
    const overlay = element("div", "it-toolkit-resource-compare-overlay");
    overlay.setAttribute("role", "presentation");
    overlay.addEventListener("click", event => {
      if (event.target === overlay) removeResourceComparison();
    });
    overlay.append(content);
    document.body.append(overlay);
    return overlay;
  }

  function comparisonSummary(result) {
    const parts = [`${result.matchCount} khớp`, `${result.mismatchCount} lệch`];
    if (result.unknownCount) parts.push(`${result.unknownCount} chưa rõ`);
    return parts.join(" · ");
  }

  function renderResourceComparison(result) {
    removeResourceComparison();
    const card = element("div", "it-toolkit-resource-comparison is-popup");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-label", "So sánh tài nguyên gói dịch vụ với VM");
    const header = element("div", "it-toolkit-resource-comparison-header");
    const title = element("div");
    title.append(element("strong", "", "So sánh tài nguyên"));
    title.append(element("small", "", `Mã dịch vụ: ${result.serviceCode} · Đã đồng bộ Computing`));
    const summary = element(
      "span",
      `it-toolkit-compare-summary ${result.mismatchCount ? "is-warn" : "is-ok"}`,
      comparisonSummary(result),
    );
    const close = element("button", "it-toolkit-resource-comparison-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Đóng so sánh tài nguyên");
    close.addEventListener("click", removeResourceComparison);
    header.append(title, summary, close);
    card.append(header);
    if (result.serviceCodeFound === false) {
      const actualCode = result.actualServiceCode ? ` Mã trên VM: ${result.actualServiceCode}.` : "";
      card.append(
        element(
          "div",
          "it-toolkit-compare-warning",
          `Mã dịch vụ không khớp. Có thể bạn đang so sánh với VM của dịch vụ khác.${actualCode}`,
        ),
      );
    }
    const rows = element("div", "it-toolkit-compare-rows");
    const stateText = { match: "Khớp", mismatch: "Lệch", unknown: "Chưa rõ" };
    for (const row of result.rows) {
      const item = element("div", `it-toolkit-compare-row is-${row.state}`);
      const label = element("div", "it-toolkit-compare-label");
      label.append(element("strong", "", row.label));
      if (row.note) label.append(element("small", "", row.note));
      const expected = element("div");
      expected.append(element("small", "", "Gói dịch vụ"), element("span", "", row.expected));
      const actual = element("div");
      actual.append(element("small", "", "VM thực tế"), element("span", "", row.actual));
      item.append(label, expected, actual, element("span", `it-toolkit-compare-state is-${row.state}`, stateText[row.state]));
      rows.append(item);
    }
    card.append(rows);
    resourceComparisonPopup(card);
  }

  function renderResourceComparisonError(message) {
    removeResourceComparison();
    const card = element("div", "it-toolkit-resource-comparison is-popup");
    card.setAttribute("role", "alertdialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-label", "Lỗi so sánh tài nguyên");
    const header = element("div", "it-toolkit-resource-comparison-header");
    header.append(element("strong", "", "So sánh tài nguyên"));
    const close = element("button", "it-toolkit-resource-comparison-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Đóng so sánh tài nguyên");
    close.addEventListener("click", removeResourceComparison);
    header.append(close);
    card.append(header, element("div", "it-toolkit-compare-warning", message));
    resourceComparisonPopup(card);
  }

  function sleep(ms) {
    return new Promise(resolve => window.setTimeout(resolve, ms));
  }

  function syncButton() {
    const heading = resourceHeadingNode();
    if (!heading) return null;
    return [...heading.querySelectorAll("button")].find(button => normalizedText(button) === "đồng bộ") ?? null;
  }

  function findSyncConfirm() {
    const dialogs = [
      ...document.querySelectorAll('[role="alertdialog"], [role="dialog"], .ui-confirm-dialog, .ui-dialog'),
    ].filter(node => {
      if (!(node instanceof HTMLElement) || node.hidden) return false;
      if (node.classList.contains("ui-hidden-container") || node.style.display === "none") return false;
      return normalizedText(node).includes("đồng bộ");
    });
    for (const dialog of dialogs) {
      const explicit = dialog.querySelector(".ui-confirm-dialog-yes, .ui-confirmdialog-yes");
      if (explicit instanceof HTMLElement && !explicit.hasAttribute("disabled")) return explicit;
      const yes = [...dialog.querySelectorAll("button")].find(
        button => !button.disabled && /^(đồng ý|yes|có|xác nhận|ok)$/i.test(normalizedText(button)),
      );
      if (yes instanceof HTMLElement) return yes;
    }
    return null;
  }

  async function waitForSyncConfirm(timeoutMs = 1500) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const confirm = findSyncConfirm();
      if (confirm) return confirm;
      await sleep(100);
    }
    return null;
  }

  async function waitForSyncIdle(startedAt, confirmHandled = false) {
    return new Promise(resolve => {
      // Observe the whole body: PrimeFaces can replace frmMain itself after sync.
      let lastChange = Date.now();
      const observer = new MutationObserver(() => {
        lastChange = Date.now();
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });
      const timer = window.setInterval(() => {
        const now = Date.now();
        // Older Portal versions open a confirm dialog; newer ones sync immediately.
        if (!confirmHandled) {
          const confirm = findSyncConfirm();
          if (confirm) {
            confirmHandled = true;
            confirm.click();
            lastChange = now;
          }
        }
        const button = syncButton();
        const busy = !!button && (button.disabled || button.classList.contains("ui-state-disabled"));
        if (!busy && now - lastChange > 700 && now - startedAt > 1200) {
          window.clearInterval(timer);
          observer.disconnect();
          resolve(true);
        } else if (now - startedAt > 20000) {
          window.clearInterval(timer);
          observer.disconnect();
          resolve(false);
        }
      }, 200);
    });
  }

  async function syncComputingResources() {
    const button = syncButton();
    if (!button) {
      return { ok: false, message: "Không tìm thấy nút Đồng bộ. Hãy bấm Đồng bộ trên Portal rồi thử lại." };
    }
    if (button.disabled || button.classList.contains("ui-state-disabled")) {
      return { ok: false, message: "Computing đang được đồng bộ. Hãy đợi hoàn tất rồi thử lại." };
    }
    const startedAt = Date.now();
    button.click();
    const confirm = await waitForSyncConfirm();
    if (confirm) confirm.click();
    const idle = await waitForSyncIdle(startedAt, Boolean(confirm));
    if (!idle) {
      return { ok: false, message: "Đồng bộ Computing quá lâu. Hãy kiểm tra Portal rồi thử lại." };
    }
    return { ok: true };
  }

  async function compareVmResources(event) {
    const button = event?.currentTarget;
    if (button) {
      button.disabled = true;
      button.textContent = "Đang đồng bộ...";
    }
    removeResourceComparison();
    try {
      const synced = await syncComputingResources();
      if (!synced.ok) throw new Error(synced.message);
      if (button) button.textContent = "Đang so sánh...";
      const response = await sendMessage({ type: "toolkit:compare-vm-resources" });
      if (response?.error) throw new Error(response.error);
      renderResourceComparison(response.comparison);
    } catch (error) {
      renderResourceComparisonError(error instanceof Error ? error.message : "Không thể so sánh tài nguyên VM.");
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = "So sánh tài nguyên";
      }
    }
  }

  const vmCopyFields = ["Tên computing", "Tên VM", "VMID", "Username", "Password", "VMP", "ResourcePool"];

  function vmFieldValue(row) {
    // Use only the currently displayed value, never hidden PrimeFaces editors.
    const display = row.querySelector(":scope > .ui-inplace .ui-inplace-display");
    if (display && (display.closest("[hidden]") || getComputedStyle(display).display === "none")) return "";
    const valueNode = display
      ? display.querySelector(".FontBold, a, span")
      : row.querySelector(":scope > span.FontBold, :scope > a");
    if (valueNode) return (valueNode.textContent ?? "").replace(/\s+/g, " ").trim();
    const input = row.querySelector(':scope > input[type="text"]');
    if (input && !input.hidden) return input.value.trim();
    const direct = [...row.childNodes]
      .filter(node => node.nodeType === Node.TEXT_NODE)
      .map(node => node.textContent ?? "").join(" ").replace(/\s+/g, " ").trim();
    return direct.replace(/^[^:]+:\s*/, "").trim();
  }

  function renderVmFieldCopy(card) {
    for (const row of card.querySelectorAll(".ui-g-12")) {
      const rowLabel = [...row.childNodes].filter(node => node.nodeType === Node.TEXT_NODE)
        .map(node => node.textContent ?? "").join(" ").replace(/\s+/g, " ").trim();
      const label = vmCopyFields.find(field => rowLabel === `${field}:`);
      if (!label || row.querySelector(":scope > .it-toolkit-vm-field-copy")) continue;
      const button = element("button", "it-toolkit-vm-field-copy");
      button.type = "button";
      button.title = `Sao chép ${label}`;
      button.setAttribute("aria-label", `Sao chép ${label}`);
      button.append(copyIcon());
      button.addEventListener("click", async event => {
        event.stopPropagation();
        if (button.disabled) return;
        const value = vmFieldValue(row);
        const hiddenPassword = label === "Password" &&
          (/(?:\*{2,}|[•●]{2,})/.test(value) || (!value && !!row.querySelector('input[type="password"]')));
        button.disabled = true;
        try {
          if (!value || hiddenPassword) {
            throw new Error(hiddenPassword
              ? "Password đang bị che. Hãy bấm biểu tượng mắt để hiện mật khẩu rồi thử lại."
              : `Không tìm thấy giá trị ${label} đang hiển thị.`);
          }
          await navigator.clipboard.writeText(value);
          button.classList.add("is-copied");
          button.replaceChildren("✓");
          state.vmInfoText = `Đã sao chép ${label}.`;
          state.vmInfoKind = "success";
        } catch (error) {
          button.classList.add("is-error");
          button.replaceChildren("!");
          state.vmInfoText = error instanceof Error ? error.message : `Không thể sao chép ${label}.`;
          state.vmInfoKind = "error";
        }
        scheduleRender();
        window.setTimeout(() => {
          button.disabled = false;
          button.classList.remove("is-copied", "is-error");
          button.replaceChildren(copyIcon());
        }, 1600);
      });
      const inplace = row.querySelector(":scope > .ui-inplace");
      const value = inplace || row.querySelector(":scope > span.FontBold, :scope > a");
      if (value) value.after(button);
      else row.append(button);
    }
  }

  function renderDetail() {
    const heading = [...document.querySelectorAll("#frmMain .card .mb-1")].find(
      node => node.querySelector("span")?.textContent?.trim() === "Thông tin",
    );
    if (!heading) return;
    renderVmFieldCopy(heading.closest(".card"));
    let root = heading.querySelector(":scope > .it-toolkit-vm-info-copy");
    if (!root) {
      root = element("div", "it-toolkit-vm-info-copy");
      heading.append(root);
    }
    if (!root.querySelector(".it-toolkit-vm-info-copy-quick")) {
      root.replaceChildren();
      const quick = element("button", "it-toolkit-vm-info-copy-button it-toolkit-vm-info-copy-quick", "Copy VM");
      quick.type = "button";
      quick.title = "Sao chép ngay toàn bộ thông tin VM";
      quick.addEventListener("click", copyCurrentVmInfo);
      const advanced = element("button", "it-toolkit-vm-info-copy-button it-toolkit-vm-info-copy-advanced", "Copy nâng cao");
      advanced.type = "button";
      advanced.title = "Chỉnh sửa, thêm nội dung và Tag Element trước khi sao chép";
      advanced.addEventListener("click", openVmComposer);
      root.append(quick, advanced);
    }
    // Resource comparison and the resource copy button now live on the Service
    // page only, so drop anything an older render injected here.
    const resourceHeading = resourceHeadingNode();
    resourceHeading?.querySelector(".it-toolkit-resource-compare-button")?.remove();
    resourceHeading?.querySelector(".it-toolkit-resource-copy-button")?.remove();
    let status = document.getElementById("it-toolkit-vm-info-toast");
    if (!status) {
      status = element("div", "it-toolkit-vm-info-copy-status");
      status.id = "it-toolkit-vm-info-toast";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      document.body.append(status);
    }
    const quick = root.querySelector(".it-toolkit-vm-info-copy-quick");
    if (quick) {
      quick.disabled = state.vmInfoBusy;
      quick.classList.toggle("is-copied", state.vmInfoCopied);
      quick.classList.toggle("is-error", state.vmInfoKind === "error");
      const label = state.vmInfoBusy ? "Đang lấy..." : state.vmInfoCopied ? "✓ Đã copy" : "Copy VM";
      if (quick.textContent !== label) quick.textContent = label;
    }
    const advanced = root.querySelector(".it-toolkit-vm-info-copy-advanced");
    if (advanced) {
      advanced.disabled = state.vmComposerLoading;
      advanced.classList.toggle("is-open", state.vmComposerOpen);
      const label = state.vmComposerLoading ? "Đang mở..." : "Copy nâng cao";
      if (advanced.textContent !== label) advanced.textContent = label;
    }
    if (status) {
      if (status.textContent !== state.vmInfoText) status.textContent = state.vmInfoText;
      status.classList.remove("is-success", "is-error", "is-working");
      if (state.vmInfoKind) status.classList.add(`is-${state.vmInfoKind}`);
      status.hidden = !state.vmInfoText;
      if (state.vmInfoText && state.vmInfoKind !== "working") {
        window.clearTimeout(vmInfoToastTimer);
        vmInfoToastTimer = window.setTimeout(() => {
          state.vmInfoText = "";
          scheduleRender();
        }, 2600);
      }
    }
  }

  function renderOtpTool() {
    const control = otpControl();
    if (!control) {
      if (
        document.querySelector(".it-toolkit-otp-tools, .it-toolkit-otp-anchor") ||
        document.getElementById(otpMenuId) ||
        state.otpCodes.length ||
        state.otpLoaded
      ) {
        removeOtpTool();
      }
      return;
    }
    const placement = otpToolsPlacement(control);
    if (!placement) return;
    let root = control.dialog.querySelector(".it-toolkit-otp-tools");
    if (!root) {
      root = element("div", "it-toolkit-otp-tools");
      const button = element("button", "it-toolkit-otp-button", "Đang tải mã...");
      button.type = "button";
      button.title = "Điền mã OTP đang hiển thị";
      button.addEventListener("click", pasteAuthenticatorCode);
      const picker = element("button", "it-toolkit-otp-picker", "▾");
      picker.type = "button";
      picker.title = "Chọn mã Authenticator khác";
      picker.setAttribute("aria-label", "Chọn mã Authenticator khác");
      picker.setAttribute("aria-controls", otpMenuId);
      picker.addEventListener("click", toggleAuthenticatorCodes);
      root.append(button, picker, element("span", "it-toolkit-otp-status"));
    }
    let row = placement.target.closest(".it-toolkit-otp-input-row");
    if (!row) {
      row = element("div", "it-toolkit-otp-input-row");
      placement.parent.insertBefore(row, placement.target);
      row.append(placement.target);
    }
    placement.target.classList.add("it-toolkit-otp-anchor");
    if (root.parentElement !== row) row.append(root);
    if (!state.otpLoaded && !state.otpBusy) void loadAuthenticatorCodes(false);
    const selected = selectedOtpCode();
    const button = root.querySelector(".it-toolkit-otp-button");
    if (button) {
      button.disabled = state.otpBusy;
      const account = selected ? selected.issuer || selected.label || "Authenticator" : "";
      const label = selected ? `${account}: ${selected.code}` : state.otpBusy ? "Đang tải mã..." : "Chọn mã OTP";
      if (button.textContent !== label) button.textContent = label;
      button.classList.toggle("is-success", state.otpKind === "success");
    }
    const picker = root.querySelector(".it-toolkit-otp-picker");
    if (picker) {
      picker.disabled = state.otpBusy;
      picker.setAttribute("aria-expanded", String(state.otpMenuOpen));
    }
    let menu = document.getElementById(otpMenuId);
    if (!menu) {
      menu = element("div", "it-toolkit-otp-menu");
      menu.id = otpMenuId;
      menu.setAttribute("role", "listbox");
      document.body.append(menu);
    }
    if (menu) {
      menu.hidden = !state.otpMenuOpen;
      const signature = `${state.otpSelectedId}|${state.otpCodes.map(item => `${item.id}:${item.code}`).join("|")}`;
      if (menu.dataset.signature !== signature) {
        menu.dataset.signature = signature;
        menu.replaceChildren(
          ...state.otpCodes.map(item => {
            const itemButton = element("button", "it-toolkit-otp-account");
            itemButton.type = "button";
            itemButton.append(
              element("strong", "", `${item.issuer || "Authenticator"}: ${item.code}`),
              element("small", "", item.label || ""),
            );
            itemButton.classList.toggle("is-selected", item.id === state.otpSelectedId);
            itemButton.addEventListener("click", () => fillOtpCode(item));
            return itemButton;
          }),
        );
      }
      positionOtpMenu(menu, root);
    }
    const status = root.querySelector(".it-toolkit-otp-status");
    if (status) {
      if (status.textContent !== state.otpText) status.textContent = state.otpText;
      status.classList.toggle("is-error", state.otpKind === "error");
      status.hidden = !state.otpText || state.otpKind === "success";
    }
  }

  function render() {
    renderQueued = false;
    if (stopped) return;
    if (location.pathname === servicePath) renderService();
    if (location.pathname === createPath || location.pathname === createPlusPath) renderCreate();
    if (location.pathname === detailPath) {
      renderDetail();
    }
    renderVmComposer();
    renderOtpTool();
    reportMonitorSnapshot();
  }

  function scheduleRender() {
    if (stopped || renderQueued) return;
    renderQueued = true;
    queueMicrotask(render);
  }

  if (globalThis.chrome?.runtime?.onMessage?.addListener) {
    runtimeMessageHandler = message => {
      if (message?.type === "toolkit:portal-tools-enabled") {
        setPortalToolsEnabled(message.enabled !== false);
        return;
      }
      if (message?.type === "toolkit:monitor-tab-selection") {
        const source = monitorSourceForPage();
        if (source && message.source === source) {
          setMonitorTabSelected(source, message.selected === true);
          window.clearTimeout(monitorReloadTimer);
          state.monitorSignature = "";
          if (message.selected === true) {
            startMonitorTitle(source);
            reportMonitorSnapshot();
            void scheduleFastMonitorReload();
          } else {
            stopMonitorTitle();
          }
        }
        return;
      }
      if (
        message?.type === "toolkit:vm-config-updated" &&
        (location.pathname === createPath || location.pathname === createPlusPath)
      ) {
        state.config = message.config ?? null;
        state.vmName = typeof message.vmName === "string" ? message.vmName.trim() : "";
        const summary = state.config ? configText(state.config) : "chưa có cấu hình";
        setStatus(`Đã nhận cấu hình mới: ${summary}.`, "success");
      }
    };
    globalThis.chrome.runtime.onMessage.addListener(runtimeMessageHandler);
  }
  sendMessage({ type: "toolkit:get-portal-tools-enabled" })
    .then(response => {
      if (typeof response?.enabled === "boolean") setPortalToolsEnabled(response.enabled);
    })
    .catch(() => {});

  if (location.pathname === createPath || location.pathname === createPlusPath) {
    sendMessage({ type: "toolkit:get-vm-config" })
      .then(response => {
        if (response?.config) state.config = response.config;
        else if (response?.error) setStatus(response.error, "error");
        state.vmName = typeof response?.vmName === "string" ? response.vmName.trim() : "";
        scheduleRender();
      })
      .catch(error => setStatus(error instanceof Error ? error.message : String(error), "error"));
    void loadPasswordOptions();
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        sendMessage({ type: "toolkit:get-vm-config" })
          .then(response => {
            state.config = response?.config ?? null;
            state.vmName = typeof response?.vmName === "string" ? response.vmName.trim() : "";
            scheduleRender();
          })
          .catch(error => setStatus(error instanceof Error ? error.message : String(error), "error"));
      }
    });
  }

  const observer = new MutationObserver(scheduleRender);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("pointerdown", handlePasswordOptionsOutside, true);
  document.addEventListener("keydown", handlePasswordOptionsKey);
  document.addEventListener("scroll", scheduleRender, true);
  window.addEventListener("resize", scheduleRender);
  window.addEventListener(
    "pagehide",
    () => {
      stopped = true;
      observer.disconnect();
      document.removeEventListener("pointerdown", handlePasswordOptionsOutside, true);
      document.removeEventListener("keydown", handlePasswordOptionsKey);
      document.removeEventListener("scroll", scheduleRender, true);
      window.removeEventListener("resize", scheduleRender);
      if (runtimeMessageHandler && globalThis.chrome?.runtime?.onMessage?.removeListener) {
        globalThis.chrome.runtime.onMessage.removeListener(runtimeMessageHandler);
      }
      window.clearTimeout(vmInfoToastTimer);
      window.clearTimeout(vmInfoCopiedTimer);
      window.clearTimeout(otpRefreshTimer);
      window.clearTimeout(monitorReloadTimer);
      stopMonitorTitle();
      removeOtpTool();
      document.querySelector(".it-toolkit-vm-composer-overlay")?.remove();
      document.getElementById("it-toolkit-vm-info-toast")?.remove();
      document.getElementById("it-toolkit-password-options-popover")?.remove();
    },
    { once: true },
  );
  void initializeMonitorSelection();
  scheduleRender();
})();
