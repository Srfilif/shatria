/**
 * charts.js — Canvas chart tied to a real metric series. Redraws on data and
 * resize.
 */

import { useEffect, useRef } from 'react';
import { createChart, drawChart } from '../../visualization/charts.js';

export function useChart(values, options = {}, { title = '', color = '#5fd3ff', fill = true } = {}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    createChart(canvas, { title, color, fill });
    drawChart(canvas, values || [], options);
  }, [values, options, title, color, fill]);

  useEffect(() => {
    if (!window.ResizeObserver || !canvasRef.current) return undefined;
    const observer = new ResizeObserver(() => {
      if (canvasRef.current) drawChart(canvasRef.current, values || [], options);
    });
    observer.observe(canvasRef.current);
    return () => observer.disconnect();
  }, [values, options]);

  return canvasRef;
}
