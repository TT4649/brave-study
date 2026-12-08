(() => {
  'use strict';

  const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
  const fullView = () => ({zoom:1,x:.5,y:.5,select:true});

  function cropViewport(image, view, options) {
    const surface = document.createElement('div');
    surface.className = 'cropSurface68';
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label','切り取り範囲を選ぶ写真');
    surface.append(canvas);
    const context = canvas.getContext('2d');
    const points = new Map();
    let drag, multi, suppress;
    let geometry;

    function draw() {
      const width = surface.clientWidth, height = surface.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(3,devicePixelRatio || 1);
      const pixelWidth = Math.round(width*dpr), pixelHeight = Math.round(height*dpr);
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      context.setTransform(dpr,0,0,dpr,0,0);
      context.clearRect(0,0,width,height);
      const ratio = Math.min(width/image.naturalWidth,height/image.naturalHeight)*view.zoom;
      const w = image.naturalWidth*ratio, h = image.naturalHeight*ratio;
      view.x = w<=width ? .5 : clamp(view.x,width/(2*w),1-width/(2*w));
      view.y = h<=height ? .5 : clamp(view.y,height/(2*h),1-height/(2*h));
      const x = width/2-view.x*w, y = height/2-view.y*h;
      geometry = {width,height,w,h,x,y};
      context.drawImage(image,x,y,w,h);
      function box(rect,color,number) {
        if (!rect) return;
        const left = x+rect.x*w, top = y+rect.y*h, rw = rect.w*w, rh = rect.h*h;
        context.lineWidth = 4;
        context.strokeStyle = '#131615';
        context.strokeRect(left,top,rw,rh);
        context.lineWidth = 2;
        context.strokeStyle = color;
        context.strokeRect(left,top,rw,rh);
        context.fillStyle = color;
        if (number) {
          context.font = 'bold 13px sans-serif';
          const badge = Math.max(20,context.measureText(String(number)).width+9);
          context.fillRect(left,top,badge,18);
          context.fillStyle = '#141414';
          context.fillText(number,left+4,top+13);
        } else {
          for (const dx of [0,rw]) for (const dy of [0,rh]) {
            context.beginPath();
            context.arc(left+dx,top+dy,5,0,2*Math.PI);
            context.fill();
          }
        }
      }
      options.candidates?.forEach((rect,i)=>box(rect,'#73b4ff',i+1));
      options.saved.forEach((entry,i)=>box(entry.r,'#ffd457',i+1));
      box(options.current(),'#fff0aa');
      surface.dataset.zoom = String(view.zoom);
    }

    function local(event) {
      const bounds = canvas.getBoundingClientRect();
      return {x:event.clientX-bounds.left,y:event.clientY-bounds.top};
    }
    function source(point, limits = true) {
      const x = (point.x-geometry.x)/geometry.w, y = (point.y-geometry.y)/geometry.h;
      return limits ? {x:clamp(x,0,1),y:clamp(y,0,1)} : {x,y};
    }
    function midpoint(first,second) { return {x:(first.x+second.x)/2,y:(first.y+second.y)/2}; }
    function distance(first,second) { return Math.hypot(first.x-second.x,first.y-second.y); }
    function rectFrom(a,b) { return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)}; }
    function zoomAround(zoom,known,point) {
      const multiplier = clamp(zoom,1,8)/view.zoom;
      view.zoom *= multiplier;
      view.x = known.x+(geometry.width/2-point.x)/(geometry.w*multiplier);
      view.y = known.y+(geometry.height/2-point.y)/(geometry.h*multiplier);
      draw();
    }
    function focus(rect) {
      if (!geometry || !rect) return;
      const rw = geometry.w/view.zoom*rect.w, rh = geometry.h/view.zoom*rect.h;
      view.zoom = clamp(Math.min(geometry.width/(rw*1.24),geometry.height/(rh*1.24)),1,5);
      view.x = rect.x+rect.w/2;
      view.y = rect.y+rect.h/2;
      view.select = false;
      options.mode();
      draw();
    }
    canvas.addEventListener('pointerdown',event=>{
      if (!geometry || (event.pointerType==='mouse' && event.button!==0)) return;
      const p = local(event);
      points.set(event.pointerId,p);
      canvas.setPointerCapture(event.pointerId);
      if (points.size===2) {
        const [a,b] = points.values();
        if (drag && !drag.pan) options.change(drag.old);
        multi = {distance:Math.max(distance(a,b),1),zoom:view.zoom,source:source(midpoint(a,b),false)};
        drag = null;
        suppress = true;
        return;
      }
      if (points.size!==1 || suppress) return;
      const current = options.current();
      let anchor = source(p);
      const original = anchor;
      let corner = null;
      if (current) {
        for (const x of [0,1]) for (const y of [0,1]) {
          const target = {x:current.x+x*current.w,y:current.y+y*current.h};
          if (Math.hypot((target.x-original.x)*geometry.w,(target.y-original.y)*geometry.h)<=20) {
            corner = {x:current.x+(1-x)*current.w,y:current.y+(1-y)*current.h};
          }
        }
      }
      drag = {point:p,old:current,anchor:corner||anchor,pan:!corner&&!view.select,x:view.x,y:view.y,moved:false,resize:Boolean(corner)};
    });
    canvas.addEventListener('pointermove',event=>{
      if (!points.has(event.pointerId)) return;
      const p = local(event);
      points.set(event.pointerId,p);
      if (multi && points.size===2) {
        const [a,b] = points.values();
        zoomAround(multi.zoom*distance(a,b)/multi.distance,multi.source,midpoint(a,b));
        view.select = view.zoom===1;
        options.mode();
        return;
      }
      if (!drag || suppress || (!drag.moved && distance(p,drag.point)<5)) return;
      drag.moved = true;
      if (drag.pan) {
        view.x = drag.x+(drag.point.x-p.x)/geometry.w;
        view.y = drag.y+(drag.point.y-p.y)/geometry.h;
      } else options.change(rectFrom(drag.anchor,source(p)));
      draw();
    });
    function end(event,cancelled) {
      points.delete(event.pointerId);
      if (!points.size) { multi=null;suppress=false; }
      if (!drag) return;
      const current = options.current();
      if (cancelled) options.change(drag.old);
      else if (!drag.moved) {
        const p = source(local(event),false);
        const index = options.saved.findIndex(({r})=>p.x>=r.x&&p.y>=r.y&&p.x<=r.x+r.w&&p.y<=r.y+r.h);
        if (index>=0) options.activate(index);
      } else if (!drag.pan && !drag.resize && current?.w>.01 && current?.h>.01 && view.zoom<=1.01) focus(current);
      drag = null;
      draw();
    }
    canvas.addEventListener('pointerup',event=>end(event,false));
    canvas.addEventListener('pointercancel',event=>end(event,true));
    const resize = new ResizeObserver(draw);
    resize.observe(surface);
    return {
      surface,draw,focus,
      reset() { Object.assign(view,fullView());options.mode();draw(); },
      destroy() { resize.disconnect(); }
    };
  }

  function pairedPreview() {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'cropPaired70';
    const title = document.createElement('strong');
    const image = document.createElement('span');
    const zoom = document.createElement('span');
    zoom.textContent = '🔍';
    zoom.setAttribute('aria-hidden','true');
    control.append(title,image,zoom);
    let current, index;

    control.onclick = () => {
      if (!current) return;
      const dialog = document.createElement('dialog');
      dialog.className = 'cropReference68';
      dialog.setAttribute('aria-label',title.textContent);
      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = '閉じる';
      close.onclick = () => dialog.close();
      const picture = current(1600);
      dialog.append(picture,close);
      dialog.addEventListener('close',()=>{
        dispose(picture);
        dialog.remove();
        control.focus({preventScroll:true});
      },{once:true});
      document.body.append(dialog);
      dialog.showModal();
    };

    function dispose(picture) {
      if (picture?.tagName === 'IMG') URL.revokeObjectURL(picture.src);
    }

    function render(number, makePicture) {
      if (number === index && Boolean(makePicture) === Boolean(current)) return;
      index = number;
      current = makePicture;
      dispose(image.firstElementChild);
      image.replaceChildren(...(makePicture ? [makePicture(250)] : []));
      title.textContent = makePicture ? '第'+(index+1)+'問の問題画像' : 'すべての答えを切り取り済み';
      control.disabled = !makePicture;
      control.setAttribute('aria-label',makePicture ? title.textContent+'を拡大' : title.textContent);
      zoom.hidden = !makePicture;
    }

    return {control,render};
  }

  function pickPhoto(callback, camera, cancelled) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (camera) input.setAttribute('capture','environment');
    input.hidden = true;
    input.addEventListener('change',()=>{
      const photo = input.files[0];
      input.remove();
      if (photo) callback(photo);
    },{once:true});
    input.addEventListener('cancel',()=>{input.remove();cancelled?.();},{once:true});
    document.body.append(input);
    input.click();
  }

  function shutterEffect(button) {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      button?.animate?.([{transform:'scale(1)'},{transform:'scale(.87)'},{transform:'scale(1)'}],{duration:155,easing:'ease-out'});
    }
  }

  window.CaptureView68 = {cropViewport,fullView,pairedPreview,pickPhoto,shutterEffect};
})();
