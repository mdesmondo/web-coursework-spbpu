document.addEventListener('DOMContentLoaded', () => {
    const zone3 = document.getElementById('zone3');
    const zone2 = document.getElementById('zone2');
    const wordsInput = document.getElementById('wordsInput');
    const parseBtn = document.getElementById('parseBtn');
    const outputBox = document.getElementById('outputBox');
    const statsBox = document.getElementById('statsBox');
  
    if (!zone3 || !zone2 || !wordsInput || !parseBtn) return;
  
    // Случайный первоначальный цвет при каждом обновлении страницы
    const initialColor = getRandomInitialColor();
    let draggedElement = null;
    let dragOffsetX = 0;
    let dragOffsetY = 0;
    let zIndexCounter = 10;
    const clickCounts = {};
  
    function getRandomInitialColor() {
      const hue = Math.floor(Math.random() * 360);
      return `hsl(${hue}, 30%, 78%)`;
    }
  
    function getRandomActiveColor() {
      const hue = Math.floor(Math.random() * 360);
      return `hsl(${hue}, 78%, 58%)`;
    }
  
    function isNumberToken(str) {
      return /^-?\d+(\.\d+)?$/.test(str);
    }
  
    function isUpperCaseStart(str) {
      const first = str.charAt(0);
      return first === first.toUpperCase() && first !== first.toLowerCase();
    }
  
    function getTimesWord(count) {
      const m100 = count % 100;
      const m10 = count % 10;
      if (m100 >= 11 && m100 <= 14) return 'раз';
      if (m10 >= 2 && m10 <= 4) return 'раза';
      return 'раз';
    }
  
    function updateStats() {
      const activeEntries = Object.entries(clickCounts).filter(([, c]) => c > 0);
      if (activeEntries.length === 0) {
        statsBox.textContent = 'Перетащите овальные блоки в поле 2 и нажмите на них';
        return;
      }
      const textParts = activeEntries.map(([label, count], idx) => {
        const prefix = idx === 0 ? 'Нажали ' : '';
        return `${prefix}${count} ${getTimesWord(count)} на элемент “${label}”`;
      });
      statsBox.textContent = textParts.join(' и ');
    }
  
    function parseWords() {
      zone3.innerHTML = '';
      zone2.innerHTML = '';
      outputBox.innerHTML = '';
      Object.keys(clickCounts).forEach(key => delete clickCounts[key]);
      updateStats();
  
      // Разбиваем строку по дефису и тире
      const tokens = wordsInput.value
        .split(/[-–—]+/)
        .map(item => item.trim())
        .filter(Boolean);
  
      const lowerWords = [];
      const upperWords = [];
      const numbers = [];
  
      tokens.forEach(token => {
        if (isNumberToken(token)) {
          numbers.push(token);
        } else if (isUpperCaseStart(token)) {
          upperWords.push(token);
        } else {
          lowerWords.push(token);
        }
      });
  
      // Сортировка по алфавиту и по возрастанию чисел
      lowerWords.sort((a, b) => a.localeCompare(b, 'ru'));
      upperWords.sort((a, b) => a.localeCompare(b, 'ru'));
      numbers.sort((a, b) => Number(a) - Number(b));
  
      // Ассоциативный массив
      const assocArray = {};
      lowerWords.forEach((w, i) => { assocArray[`a${i + 1}`] = w; });
      upperWords.forEach((w, i) => { assocArray[`b${i + 1}`] = w; });
      numbers.forEach((n, i) => { assocArray[`n${i + 1}`] = n; });
  
      Object.entries(assocArray).forEach(([key, value], index) => {
        const oval = document.createElement('div');
        oval.className = 'word-oval';
        oval.draggable = true;
        oval.dataset.key = key;
        oval.dataset.word = value;
        oval.dataset.label = `${key} ${value}`;
        oval.dataset.order = String(index);
        oval.dataset.zone = '3';
        oval.textContent = `${key} ${value}`;
        oval.style.backgroundColor = initialColor;
  
        oval.addEventListener('dragstart', e => {
          draggedElement = oval;
          const rect = oval.getBoundingClientRect();
          dragOffsetX = e.clientX - rect.left;
          dragOffsetY = e.clientY - rect.top;
          e.dataTransfer.setData('text/plain', key);
        });
  
        oval.addEventListener('click', () => {
          if (oval.dataset.zone !== '2') return;
  
          const span = document.createElement('span');
          span.textContent = oval.dataset.word;
          span.style.color = oval.dataset.activeColor;
          outputBox.appendChild(span);
  
          const label = oval.dataset.label;
          clickCounts[label] = (clickCounts[label] || 0) + 1;
          updateStats();
        });
  
        zone3.appendChild(oval);
      });
    }
  
    // Перетаскивание в поле 2 и свободное перемещение внутри него
    zone2.addEventListener('dragover', e => {
      e.preventDefault();
    });
  
    zone2.addEventListener('drop', e => {
      e.preventDefault();
      if (!draggedElement) return;
  
      if (draggedElement.dataset.zone === '3') {
        const newColor = getRandomActiveColor();
        draggedElement.dataset.activeColor = newColor;
        draggedElement.style.backgroundColor = newColor;
        draggedElement.dataset.zone = '2';
        zone2.appendChild(draggedElement);
      }
  
      const rect = zone2.getBoundingClientRect();
      const rawX = e.clientX - rect.left - dragOffsetX;
      const rawY = e.clientY - rect.top - dragOffsetY;
  
      const maxX = Math.max(0, zone2.clientWidth - draggedElement.offsetWidth);
      const maxY = Math.max(0, zone2.clientHeight - draggedElement.offsetHeight);
  
      draggedElement.style.position = 'absolute';
      draggedElement.style.left = `${Math.min(Math.max(0, rawX), maxX)}px`;
      draggedElement.style.top = `${Math.min(Math.max(0, rawY), maxY)}px`;
      draggedElement.style.zIndex = String(++zIndexCounter);
  
      draggedElement = null;
    });
  
    // Возврат из поля 2 обратно в поле 3 на свое отсортированное место
    zone3.addEventListener('dragover', e => {
      e.preventDefault();
    });
  
    zone3.addEventListener('drop', e => {
      e.preventDefault();
      if (!draggedElement) return;
  
      draggedElement.dataset.zone = '3';
      draggedElement.style.position = '';
      draggedElement.style.left = '';
      draggedElement.style.top = '';
      draggedElement.style.zIndex = '';
      draggedElement.style.backgroundColor = initialColor;
  
      const targetOrder = Number(draggedElement.dataset.order);
      const siblings = Array.from(zone3.children).filter(el => el !== draggedElement);
      const nextSibling = siblings.find(el => Number(el.dataset.order) > targetOrder);
  
      if (nextSibling) {
        zone3.insertBefore(draggedElement, nextSibling);
      } else {
        zone3.appendChild(draggedElement);
      }
  
      draggedElement = null;
    });
  
    parseBtn.addEventListener('click', parseWords);
    parseWords();
  });