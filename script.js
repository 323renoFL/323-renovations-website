document.querySelectorAll('.copy').forEach(function (el) {
  el.textContent = el.textContent.replace('[YEAR]', new Date().getFullYear());
});

var ESTIMATE_WORKER_URL = "https://323-renovations-estimate-form.323renovationsllc.workers.dev";
var SERVICE_BY_PAGE = {
  builtins: "Custom Built-Ins",
  mediawalls: "Media Wall",
  closets: "Custom Closet",
  cabinetry: "Custom Cabinetry"
};

var MAX_FILE_SIZE = 5 * 1024 * 1024;
var MAX_TOTAL_UPLOAD_SIZE = 20 * 1024 * 1024;

document.querySelectorAll('.upload-zone').forEach(function (zone) {
  var input = zone.querySelector('input[type="file"]');
  var list = zone.querySelector('.upload-file-list');
  var maxFiles = input.multiple ? 10 : 1;

  function removeAt(fileList, index) {
    var dt = new DataTransfer();
    Array.prototype.forEach.call(fileList, function (file, i) {
      if (i !== index) dt.items.add(file);
    });
    return dt.files;
  }

  function renderList() {
    list.innerHTML = '';
    Array.prototype.forEach.call(input.files, function (file, i) {
      var row = document.createElement('div');
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.justifyContent = 'space-between';
      row.style.gap = '8px';
      var label = document.createElement('span');
      label.textContent = file.name + ' (' + (file.size / 1024 / 1024).toFixed(1) + 'MB)';
      label.style.overflow = 'hidden';
      label.style.textOverflow = 'ellipsis';
      label.style.whiteSpace = 'nowrap';
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.style.background = 'none';
      remove.style.border = 'none';
      remove.style.color = 'var(--accent)';
      remove.style.fontWeight = '600';
      remove.style.fontSize = '11px';
      remove.style.cursor = 'pointer';
      remove.style.flexShrink = '0';
      remove.addEventListener('click', function (e) {
        e.stopPropagation();
        setFiles(removeAt(input.files, i));
      });
      row.appendChild(label);
      row.appendChild(remove);
      list.appendChild(row);
    });
  }

  function setFiles(fileList) {
    var dt = new DataTransfer();
    var accepted = 0;
    var rejected = [];
    Array.prototype.forEach.call(fileList, function (file) {
      if (!/^image\/(jpeg|png)$/.test(file.type)) {
        rejected.push(file.name + ' (not a JPG/PNG)');
      } else if (file.size > MAX_FILE_SIZE) {
        rejected.push(file.name + ' (over 5MB)');
      } else if (accepted >= maxFiles) {
        rejected.push(file.name + ' (limit is ' + maxFiles + ' file' + (maxFiles > 1 ? 's' : '') + ')');
      } else {
        dt.items.add(file);
        accepted++;
      }
    });
    input.files = dt.files;
    renderList();
    var warn = zone.querySelector('.upload-warn');
    if (rejected.length) {
      if (!warn) {
        warn = document.createElement('div');
        warn.className = 'upload-warn';
        warn.style.fontSize = '11px';
        warn.style.color = '#b42318';
        warn.style.width = '100%';
        list.parentNode.insertBefore(warn, list.nextSibling);
      }
      warn.textContent = 'Skipped: ' + rejected.join(', ');
    } else if (warn) {
      warn.remove();
    }
  }

  zone.addEventListener('click', function (e) {
    if (e.target === input) return;
    input.click();
  });
  input.addEventListener('change', function () {
    setFiles(input.files);
  });
  zone.addEventListener('dragover', function (e) {
    e.preventDefault();
    zone.style.borderColor = 'var(--accent)';
  });
  zone.addEventListener('dragleave', function () {
    zone.style.borderColor = 'var(--line)';
  });
  zone.addEventListener('drop', function (e) {
    e.preventDefault();
    zone.style.borderColor = 'var(--line)';
    setFiles(e.dataTransfer.files);
  });
});

function formStatus(form, text, isError) {
  var status = form.querySelector('.form-status-msg');
  if (!status) {
    status = document.createElement('div');
    status.className = 'form-status-msg';
    status.style.marginTop = '16px';
    status.style.fontFamily = "'Work Sans',sans-serif";
    status.style.fontSize = '14px';
    form.appendChild(status);
  }
  status.textContent = text;
  status.style.color = isError ? '#b42318' : '#15803d';
}

document.addEventListener('submit', function (e) {
  var form = e.target;
  if (form.tagName !== 'FORM') return;
  var panel = form.closest('.page-panel');
  if (!panel) return;
  e.preventDefault();

  var pageId = panel.getAttribute('data-page');
  var textInputs = form.querySelectorAll('input[type="text"]');
  var name = textInputs.length > 0 ? textInputs[0].value.trim() : '';
  var zip = textInputs.length > 1 ? textInputs[1].value.trim() : '';
  var dimensions = textInputs.length > 2 ? textInputs[2].value.trim() : '';
  var phoneInput = form.querySelector('input[type="tel"]');
  var emailInput = form.querySelector('input[type="email"]');
  var dateInput = form.querySelector('input[type="date"]');
  var textarea = form.querySelector('textarea');
  var select = form.querySelector('select');

  var phone = phoneInput ? phoneInput.value.trim() : '';
  var email = emailInput ? emailInput.value.trim() : '';
  var service = select ? select.value : (SERVICE_BY_PAGE[pageId] || pageId);
  var message = textarea ? textarea.value.trim() : '';

  var extras = [];
  var checkedRadio = form.querySelector('input[type="radio"]:checked');
  if (checkedRadio) {
    var radioLabel = form.querySelector('label[for="' + checkedRadio.id + '"]');
    if (radioLabel) extras.push('Budget: ' + radioLabel.textContent.trim());
  }
  if (zip) extras.push('ZIP: ' + zip);
  if (dimensions) extras.push('Dimensions: ' + dimensions);
  if (dateInput && dateInput.value) extras.push('Desired completion: ' + dateInput.value);
  if (extras.length) message = message + (message ? '\n\n' : '') + extras.join('\n');

  if (!name || !phone || !email) {
    formStatus(form, 'Please fill in your name, phone, and email.', true);
    return;
  }

  var fileInputs = form.querySelectorAll('input[type="file"]');
  var requestOptions;

  if (fileInputs.length > 0) {
    var totalBytes = 0;
    fileInputs.forEach(function (fi) {
      Array.prototype.forEach.call(fi.files, function (f) { totalBytes += f.size; });
    });
    if (totalBytes > MAX_TOTAL_UPLOAD_SIZE) {
      formStatus(form, 'Your photos add up to more than 20MB total. Please remove a few and try again.', true);
      return;
    }

    var fd = new FormData();
    fd.append('name', name);
    fd.append('phone', phone);
    fd.append('email', email);
    fd.append('service', service);
    fd.append('message', message);
    fd.append('page', pageId);
    if (fileInputs[0]) {
      Array.prototype.forEach.call(fileInputs[0].files, function (file) {
        fd.append('existing_photos', file, file.name);
      });
    }
    if (fileInputs[1] && fileInputs[1].files[0]) {
      fd.append('inspiration_photo', fileInputs[1].files[0], fileInputs[1].files[0].name);
    }
    requestOptions = { method: 'POST', body: fd };
  } else {
    requestOptions = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, phone: phone, email: email, service: service, message: message, page: pageId })
    };
  }

  var btn = form.querySelector('button[type="submit"]');
  var originalText = btn ? btn.textContent : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Sending...';
  }

  fetch(ESTIMATE_WORKER_URL, requestOptions)
    .then(function (res) { return res.json(); })
    .then(function (data) {
      if (data.ok) {
        formStatus(form, "Thanks! We'll be in touch within one business day.", false);
        form.reset();
        form.querySelectorAll('.upload-zone').forEach(function (z) {
          var l = z.querySelector('.upload-file-list');
          if (l) l.innerHTML = '';
          var w = z.querySelector('.upload-warn');
          if (w) w.remove();
        });
      } else {
        formStatus(form, data.error || 'Something went wrong. Please call us at (352) 636-0205 instead.', true);
      }
    })
    .catch(function () {
      formStatus(form, 'Something went wrong. Please call us at (352) 636-0205 instead.', true);
    })
    .finally(function () {
      if (btn) {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    });
});
