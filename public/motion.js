// One observer per document also covers the panels created after a round.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const targets = '.catalog-card,.friends-card,.arcade-storefront,.stock-review,.stock-result,.shop,#summary,#feedback,#choices,#arena,.sg-file,.stock-chart';
  function drawPreview(canvas, fraction) {
    const context = canvas.getContext('2d');
    if (!context) return;
    const heights = [81,68,74,49,61,56,72,57,44,50,37,41,23,31,24];
    const end = fraction * (heights.length - 1);
    const x = i => 26 + i * (canvas.width - 52) / (heights.length - 1);
    const y = i => heights[i] * canvas.height / 100;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 5;
    context.lineCap = context.lineJoin = 'round';
    for (let i = 0; i < end; i++) {
      const portion = Math.min(1, end - i);
      const right = x(i + portion);
      const bottom = y(i) + (y(i + 1) - y(i)) * portion;
      context.beginPath();
      context.moveTo(x(i), y(i));
      context.lineTo(right, bottom);
      context.strokeStyle = i < 4 ? '#fff3dc' : '#f1c482';
      context.stroke();
      if (i + 1 >= end) {
        context.beginPath();
        context.arc(right, bottom, 9, 0, 2 * Math.PI);
        context.fillStyle = '#fff3dc';
        context.fill();
      }
    }
  }
  function preview(canvas) {
    let frame;
    function play() {
      cancelAnimationFrame(frame);
      const start = performance.now();
      function paint(now) {
        if (!canvas.isConnected) return;
        const fraction = reduced.matches ? 1 : Math.min(1, .29 + (now - start) / 1500);
        drawPreview(canvas, fraction);
        if (fraction < 1) frame = requestAnimationFrame(paint);
      }
      paint(start);
    }
    canvas.addEventListener('pointermove', event => {
      if (reduced.matches || event.pointerType !== 'mouse') return;
      cancelAnimationFrame(frame);
      const rect = canvas.getBoundingClientRect();
      drawPreview(canvas, Math.max(.29, Math.min(1, (event.clientX - rect.left) / rect.width)));
    });
    canvas.addEventListener('pointerleave', play);
    play();
  }
  const observer = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
    for (const entry of entries) {
      const element = entry.target;
      if (!element.isConnected) continue;
      element.classList.toggle('in-view', entry.isIntersecting);
      const chart = element.querySelector('.stock canvas');
      if (entry.isIntersecting && chart && !chart.dataset.started) {
        chart.dataset.started = 'true';
        preview(chart);
      }
    }
  });
  function visit(root, added) {
    if (root.nodeType !== 1) return;
    const elements = [...root.querySelectorAll(targets)];
    if (root.matches(targets)) elements.push(root);
    for (const el of elements) {
      if (!added) {
        if (observer) observer.unobserve(el);
        continue;
      }
      const chart = el.querySelector('.stock canvas');
      if (chart) {
        drawPreview(chart, 1);
      }
      if (observer) observer.observe(el);
    }
  }
  visit(document.body, true);
  new MutationObserver(changes => {
    for (const change of changes) {
      change.removedNodes.forEach(node => visit(node, false));
      change.addedNodes.forEach(node => visit(node, true));
    }
  }).observe(document.body, {childList:true, subtree:true});
})();
