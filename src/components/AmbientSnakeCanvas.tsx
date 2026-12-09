import {useEffect, useRef} from 'react';

interface TrailNode {
  x: number;
  y: number;
  jump?: boolean;
}

interface DotTarget {
  x: number;
  y: number;
  spawnedAt: number;
}

interface EatRipple {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

function normalizeAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function AmbientSnakeCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const context = canvas.getContext('2d');
    if (!context) return;

    let animationId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    let segmentCount = 9;
    const maxSegments = 44;
    const segmentGap = 8.5;
    const headSize = 8.5;
    const bodyBaseSize = 7;
    const speed = 178;
    const orbitRadius = 26;

    let headX = Math.max(48, width * 0.16);
    let headY = Math.max(48, height * 0.55);
    let heading = -0.35;
    let mouseX = Math.max(48, width * 0.24);
    let mouseY = Math.max(48, height * 0.42);
    let orbitDirection = 1;
    let wasOrbiting = false;

    const trail: TrailNode[] = [];
    for (let index = 0; index < 80; index++) {
      trail.push({
        x: headX - Math.cos(heading) * index * 2.5,
        y: headY - Math.sin(heading) * index * 2.5,
      });
    }

    let activeDot: DotTarget | null = null;
    let nextDotAt = performance.now() + 350;
    const ripples: EatRipple[] = [];

    function isInsideCenterExclusion(x: number, y: number): boolean {
      const halfWidth = Math.min(265, width * 0.32);
      const halfHeight = Math.min(275, height * 0.34);
      return (
        Math.abs(x - width / 2) < halfWidth &&
        Math.abs(y - height / 2) < halfHeight
      );
    }

    function spawnSingleDot(now: number): DotTarget {
      const margin = 44;
      const safeWidth = Math.max(60, width - margin * 2);
      const safeHeight = Math.max(60, height - margin * 2);

      for (let attempt = 0; attempt < 40; attempt++) {
        const x = margin + Math.random() * safeWidth;
        const y = margin + Math.random() * safeHeight;
        if (isInsideCenterExclusion(x, y)) continue;
        if (Math.hypot(x - headX, y - headY) > 100 && Math.hypot(x - mouseX, y - mouseY) > 75) {
          return {x, y, spawnedAt: now};
        }
      }

      const halfWidth = Math.min(265, width * 0.32);
      const leftZoneMax = Math.max(margin + 10, width / 2 - halfWidth - 12);
      const rightZoneMin = Math.min(width - margin - 10, width / 2 + halfWidth + 12);
      const useLeft = Math.random() < 0.5;
      const x = useLeft
        ? margin + Math.random() * Math.max(10, leftZoneMax - margin)
        : rightZoneMin + Math.random() * Math.max(10, width - margin - rightZoneMin);
      const y = margin + Math.random() * safeHeight;
      return {x, y, spawnedAt: now};
    }

    function syncSize() {
      width = window.innerWidth;
      height = window.innerHeight;
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * pixelRatio);
      canvas.height = Math.floor(height * pixelRatio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      if (activeDot && isInsideCenterExclusion(activeDot.x, activeDot.y)) {
        activeDot = spawnSingleDot(performance.now());
      }
    }

    function handleMouseMove(event: MouseEvent) {
      mouseX = event.clientX;
      mouseY = event.clientY;
    }

    function handleTouchMove(event: TouchEvent) {
      const touch = event.touches[0];
      if (touch) {
        mouseX = touch.clientX;
        mouseY = touch.clientY;
      }
    }

    function step(deltaTime: number, now: number) {
      let dx = mouseX - headX;
      let dy = mouseY - headY;
      if (dx > width / 2) dx -= width;
      if (dx < -width / 2) dx += width;
      if (dy > height / 2) dy -= height;
      if (dy < -height / 2) dy += height;

      const distance = Math.hypot(dx, dy);
      let desiredAngle: number;

      if (distance <= orbitRadius * 1.9) {
        if (!wasOrbiting) {
          const cross = Math.cos(heading) * dy - Math.sin(heading) * dx;
          orbitDirection = cross >= 0 ? -1 : 1;
          wasOrbiting = true;
        }
        const fromMouseAngle = Math.atan2(-dy, -dx);
        const leadAngle = fromMouseAngle + orbitDirection * 0.85;
        desiredAngle = Math.atan2(
          Math.sin(leadAngle) * orbitRadius + dy,
          Math.cos(leadAngle) * orbitRadius + dx
        );
      } else {
        wasOrbiting = false;
        desiredAngle = Math.atan2(dy, dx);
      }

      const difference = normalizeAngle(desiredAngle - heading);
      const turnRate = distance <= orbitRadius * 2.2 ? 6.6 : 5;
      const maxTurn = turnRate * deltaTime;
      heading = Math.abs(difference) <= maxTurn
        ? desiredAngle
        : normalizeAngle(heading + Math.sign(difference) * maxTurn);

      let nextX = headX + Math.cos(heading) * speed * deltaTime;
      let nextY = headY + Math.sin(heading) * speed * deltaTime;
      let wrapped = false;
      if (nextX < 0) {
        nextX += width;
        wrapped = true;
      } else if (nextX >= width) {
        nextX -= width;
        wrapped = true;
      }
      if (nextY < 0) {
        nextY += height;
        wrapped = true;
      } else if (nextY >= height) {
        nextY -= height;
        wrapped = true;
      }

      headX = nextX;
      headY = nextY;
      const first = trail[0];
      if (wrapped || !first || Math.hypot(headX - first.x, headY - first.y) >= 2) {
        trail.unshift({x: headX, y: headY, jump: wrapped});
      }

      if (!activeDot && now >= nextDotAt) activeDot = spawnSingleDot(now);
      if (activeDot && Math.hypot(headX - activeDot.x, headY - activeDot.y) <= 13) {
        ripples.push({x: activeDot.x, y: activeDot.y, radius: 3, alpha: 0.45});
        activeDot = null;
        nextDotAt = now + 420;
        if (segmentCount < maxSegments) segmentCount += 1;
      }

      for (let index = ripples.length - 1; index >= 0; index--) {
        const ripple = ripples[index];
        ripple.radius += 34 * deltaTime;
        ripple.alpha -= 1.2 * deltaTime;
        if (ripple.alpha <= 0) ripples.splice(index, 1);
      }
    }

    function draw(now: number) {
      context.clearRect(0, 0, width, height);

      for (const ripple of ripples) {
        context.beginPath();
        context.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
        context.strokeStyle = `rgba(0, 0, 105, ${ripple.alpha.toFixed(3)})`;
        context.lineWidth = 1.2;
        context.stroke();
      }

      if (activeDot) {
        const fadeIn = Math.min(1, (now - activeDot.spawnedAt) / 260);
        const pulse = 1 + Math.sin(now * 0.005) * 0.18;
        context.save();
        context.globalAlpha = fadeIn;
        context.beginPath();
        context.arc(activeDot.x, activeDot.y, 7.5 * pulse, 0, Math.PI * 2);
        context.fillStyle = 'rgba(0, 0, 105, 0.14)';
        context.fill();
        context.beginPath();
        context.arc(activeDot.x, activeDot.y, 3.4, 0, Math.PI * 2);
        context.fillStyle = '#000069';
        context.fill();
        context.restore();
      }

      const segments: Array<{x: number; y: number}> = [{x: headX, y: headY}];
      let trailIndex = 0;
      let targetDistance = segmentGap;
      let accumulatedDistance = 0;
      while (segments.length < segmentCount && trailIndex < trail.length - 1) {
        const current = trail[trailIndex];
        const next = trail[trailIndex + 1];
        if (current.jump) {
          accumulatedDistance += 3;
          trailIndex++;
          continue;
        }
        const segmentLength = Math.hypot(next.x - current.x, next.y - current.y);
        if (segmentLength < 0.001) {
          trailIndex++;
          continue;
        }
        if (accumulatedDistance + segmentLength >= targetDistance) {
          const fraction = (targetDistance - accumulatedDistance) / segmentLength;
          segments.push({
            x: current.x + (next.x - current.x) * fraction,
            y: current.y + (next.y - current.y) * fraction,
          });
          targetDistance += segmentGap;
        } else {
          accumulatedDistance += segmentLength;
          trailIndex++;
        }
      }
      if (trailIndex + 16 < trail.length) trail.length = trailIndex + 16;

      for (let index = segments.length - 1; index >= 1; index--) {
        const segment = segments[index];
        const progress = index / segments.length;
        const size = bodyBaseSize * (1 - progress * 0.45);
        const alpha = 0.85 - progress * 0.45;
        context.fillStyle = `rgba(0, 0, 105, ${alpha.toFixed(3)})`;
        context.beginPath();
        context.roundRect(segment.x - size / 2, segment.y - size / 2, size, size, 2.2);
        context.fill();
      }

      context.fillStyle = 'rgba(0, 0, 105, 0.94)';
      context.beginPath();
      context.roundRect(headX - headSize / 2, headY - headSize / 2, headSize, headSize, 2.6);
      context.fill();
      const cosine = Math.cos(heading);
      const sine = Math.sin(heading);
      const forward = 1.8;
      const side = 2;
      context.fillStyle = '#FFFFFF';
      context.beginPath();
      context.arc(headX + cosine * forward - sine * side, headY + sine * forward + cosine * side, 0.95, 0, Math.PI * 2);
      context.arc(headX + cosine * forward + sine * side, headY + sine * forward - cosine * side, 0.95, 0, Math.PI * 2);
      context.fill();
    }

    let lastTime = performance.now();
    function loop(now: number) {
      const deltaTime = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      step(deltaTime, now);
      draw(now);
      animationId = requestAnimationFrame(loop);
    }

    syncSize();
    window.addEventListener('resize', syncSize);
    window.addEventListener('mousemove', handleMouseMove, {passive: true});
    window.addEventListener('touchmove', handleTouchMove, {passive: true});
    animationId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('touchmove', handleTouchMove);
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-0" aria-hidden="true" />;
}
  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-0" style={{zoom: 1.25}} aria-hidden="true" />;
