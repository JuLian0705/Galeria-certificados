(function(){
    const wrap = document.getElementById('wrap');
    const carousel = document.getElementById('carousel');
    const items = Array.from(carousel.querySelectorAll('.item'));
    const leftBtn = document.getElementById('left');
    const rightBtn = document.getElementById('right');
    const modalBg = document.querySelector('.modal-bg');
    const closeBtn = document.querySelector('.close');
    const pdfCanvas = document.getElementById('pdfCanvas');

    let index = Math.floor(items.length/2);
    const itemW = 240;
    const gap = 28;
    const visibleRange = 3;

    function layout(){
      const wrapRect = wrap.getBoundingClientRect();
      const centerX = wrapRect.width/2;

      items.forEach((it, i)=>{
        const offset = i - index;
        const baseX = centerX - (itemW/2) + offset*(itemW + gap);
        let x = baseX, r=0, s=1, o=1;

        if(offset === 0){ r=0; s=1; o=1; }
        else if(offset === -1){ r=18; s=0.86; o=0.9; }
        else if(offset === 1){ r=-18; s=0.86; o=0.9; }
        else if(Math.abs(offset) === 2){ r = offset < 0 ? 12 : -12; s=0.72; o=0.6; }
        else{
          const out = (offset<0)? -(wrapRect.width*.6) : (wrapRect.width*.6);
          x = centerX - itemW/2 + out;
          r = offset<0? 22 : -22;
          s = 0.56;
          o = 0;
        }

        it.style.transform = `translateX(${x}px) scale(${s}) rotateY(${r}deg)`;
        it.style.opacity = o;
        it.style.zIndex = 100 - Math.abs(offset);

        if(Math.abs(offset)>visibleRange) it.classList.add('far');
        else it.classList.remove('far');
      });
    }

    function moveTo(n){
      if(n<0 || n>items.length-1) return;
      index = n;
      layout();
    }

    // SONIDO (estilo menú de consola: "blip" suave con brillo y un toque de aire)
    let audioCtx = null;
    function playClick(){
      try{
        // Un solo AudioContext reutilizado (crear uno por clic deja de sonar tras varios clics)
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const t = audioCtx.currentTime;

        // Salida general con filtro para que suene redondo, no chillón
        const master = audioCtx.createGain();
        master.gain.value = 0.35;
        const lp = audioCtx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 3800;
        master.connect(lp);
        lp.connect(audioCtx.destination);

        // 1) Cuerpo: tono suave que sube rápido (sensación de "seleccionar")
        const body = audioCtx.createOscillator();
        const bodyGain = audioCtx.createGain();
        body.type = 'sine';
        body.frequency.setValueAtTime(520, t);
        body.frequency.exponentialRampToValueAtTime(880, t + 0.06);
        bodyGain.gain.setValueAtTime(0.0001, t);
        bodyGain.gain.exponentialRampToValueAtTime(0.6, t + 0.008);
        bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        body.connect(bodyGain); bodyGain.connect(master);

        // 2) Brillo: armónico agudo corto que le da el toque "futurista"
        const shine = audioCtx.createOscillator();
        const shineGain = audioCtx.createGain();
        shine.type = 'triangle';
        shine.frequency.setValueAtTime(1760, t + 0.02);
        shineGain.gain.setValueAtTime(0.0001, t);
        shineGain.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
        shineGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        shine.connect(shineGain); shineGain.connect(master);

        // 3) Aire: ráfaga mínima de ruido filtrado (el "whoosh" del menú)
        const len = Math.floor(audioCtx.sampleRate * 0.08);
        const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const noise = audioCtx.createBufferSource();
        noise.buffer = buf;
        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1200, t);
        bp.frequency.exponentialRampToValueAtTime(3000, t + 0.08);
        bp.Q.value = 1.2;
        const noiseGain = audioCtx.createGain();
        noiseGain.gain.value = 0.08;
        noise.connect(bp); bp.connect(noiseGain); noiseGain.connect(master);

        body.start(t);  body.stop(t + 0.18);
        shine.start(t); shine.stop(t + 0.16);
        noise.start(t); noise.stop(t + 0.08);
      }catch(e){ /* si el navegador bloquea el audio, no rompe nada */ }
    }

    // BOTONES
    rightBtn.onclick = ()=> {
      playClick();
      navigator.vibrate?.(20);
      moveTo(index+1);
    };

    leftBtn.onclick = ()=> {
      playClick();
      navigator.vibrate?.(20);
      moveTo(index-1);
    };

    // TECLADO
    window.onkeydown = e=>{
      if(e.key==="ArrowRight"){
        playClick();
        moveTo(index+1);
      }
      if(e.key==="ArrowLeft"){
        playClick();
        moveTo(index-1);
      }
    };

    // SWIPE
    let touchStartX = 0;
    let touchEndX = 0;

    wrap.addEventListener('touchstart', e => {
      touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });

    wrap.addEventListener('touchend', e => {
      touchEndX = e.changedTouches[0].screenX;
      const swipeThreshold = 50;

      if (touchEndX < touchStartX - swipeThreshold) {
        playClick();
        navigator.vibrate?.(20);
        moveTo(index + 1);
      } 
      else if (touchEndX > touchStartX + swipeThreshold) {
        playClick();
        navigator.vibrate?.(20);
        moveTo(index - 1);
      }
    }, { passive: true });

    let pdfDoc = null;
    let pageNum = 1;
    const scale = 1.5; 
    const ctx = pdfCanvas.getContext('2d');

    function renderPage(num) {
      pdfDoc.getPage(num).then(page => {
        const viewport = page.getViewport({ scale });
        pdfCanvas.height = viewport.height;
        pdfCanvas.width = viewport.width;

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport
        };
        page.render(renderContext);
        
        const pageNumDisplay = document.getElementById('pageNum');
        if(pageNumDisplay) pageNumDisplay.textContent = num;
      });
    }

    function loadPDF(url) {
      pageNum = 1;
      if (window.pdfjsLib) {
        pdfjsLib.getDocument(url).promise.then(doc => {
          pdfDoc = doc;
          const pageCountDisplay = document.getElementById('pageCount');
          if(pageCountDisplay) pageCountDisplay.textContent = pdfDoc.numPages;
          renderPage(pageNum);
        }).catch(err => console.error("Error al cargar el certificado:", err));
      }
    }

    items.forEach((it, i) => {
      it.addEventListener('click', () => {
        // Si el item no es el central, lo centramos primero
        if (i !== index) {
          moveTo(i);
          playClick();
        } else {
          // Si ya está centrado, abrimos el PDF
          const pdfUrl = it.getAttribute('data-pdf');
          if (pdfUrl) {
            playClick();
            navigator.vibrate?.(30);
            modalBg.style.display = 'flex';
            loadPDF(pdfUrl);
          }
        }
      });
    });

    // Cerrar modal
    if (closeBtn) {
      closeBtn.onclick = () => {
        modalBg.style.display = 'none';
        pdfDoc = null;
      };
    }

    // Cerrar al hacer clic en el fondo borroso
    modalBg.onclick = (e) => {
      if (e.target === modalBg) modalBg.style.display = 'none';
    };

    // Navegación interna del PDF (Siguiente/Anterior)
    document.getElementById('prev')?.addEventListener('click', () => {
      if (pdfDoc && pageNum > 1) {
        pageNum--;
        renderPage(pageNum);
      }
    });

    document.getElementById('next')?.addEventListener('click', () => {
      if (pdfDoc && pageNum < pdfDoc.numPages) {
        pageNum++;
        renderPage(pageNum);
      }
    });

    setTimeout(layout,50);
  })();