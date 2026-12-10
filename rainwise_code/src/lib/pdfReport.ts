import { jsPDF } from 'jspdf';
import type { CalculationResult } from './rainwiseMath';

function safePdfText(input: string): string {
  return String(input || '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u00b5/g, 'u')
    .replace(/[^\x20-\xFF]/g, '');
}

export function downloadCalculationPdf(result: CalculationResult): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  // Header banner
  doc.setFillColor(10, 18, 40);
  doc.rect(0, 0, pageWidth, 30, 'F');

  doc.setTextColor(34, 211, 238);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('Rainwise Feasibility Report', margin, 14);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    safePdfText(`Site: ${result.location_name}   |   Generated: ${new Date().toLocaleDateString()}`),
    margin,
    22,
  );

  y = 38;

  // Climate & Catchment Metadata Block
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentWidth, 30, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Site, Climate Source & Catchment Inputs', margin + 4, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);

  const coordLabel =
    result.latitude !== null && result.longitude !== null
      ? `${result.latitude.toFixed(3)}, ${result.longitude.toFixed(3)}`
      : 'Manual / Custom Coordinates';

  doc.text(
    safePdfText(`Rainfall Source: ${result.rainfall_source}`),
    margin + 4,
    y + 13,
  );
  doc.text(
    safePdfText(`Period: ${result.rainfall_period}   |   Annual Rainfall: ${result.annual_rainfall_mm.toLocaleString()} mm/yr   |   Coords: ${coordLabel}`),
    margin + 4,
    y + 19,
  );
  doc.text(
    safePdfText(
      `Roof: ${result.roof_length_m} m x ${result.roof_width_m} m (${result.roof_area_m2} m²)   |   Material: ${result.roof_material_label} (C=${result.runoff_coefficient})   |   Loss: ${Math.round(result.system_loss_rate * 100)}%   |   Demand: ${result.household_demand_l_day} L/day`,
    ),
    margin + 4,
    y + 25,
  );

  y += 37;

  // 4-Box Summary KPI Strip
  const boxGap = 3;
  const boxW = (contentWidth - boxGap * 3) / 4;
  const kpis = [
    {
      label: 'Annual Gross Potential',
      value: `${Math.round(result.gross_collection_l).toLocaleString()} L`,
      sub: `${result.roof_area_m2} m² x ${result.annual_rainfall_mm} mm`,
    },
    {
      label: 'Est. Usable Water (Net)',
      value: `${Math.round(result.usable_collection_l).toLocaleString()} L`,
      sub: `~${Math.round(result.avg_daily_collection_l).toLocaleString()} L/day (${result.demand_coverage_pct}%)`,
    },
    {
      label: 'Recommended Tank',
      value: `${result.recommended_tank_l.toLocaleString()} L`,
      sub: '21-day dry buffer basis',
    },
    {
      label: 'Tanker Equivalence & Cost',
      value: `$${result.indicative_cost.toLocaleString()}`,
      sub: `~${result.annual_tanker_loads_saved} tanker loads (${result.water_tanker_capacity_l.toLocaleString()}L)/yr`,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (boxW + boxGap);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, y, boxW, 22, 1.5, 1.5, 'FD');

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(safePdfText(kpi.label), x + 3, y + 6);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(safePdfText(kpi.value), x + 3, y + 13);

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(safePdfText(kpi.sub), x + 3, y + 18.5);
  });

  y += 29;

  // Monthly Rainfall & Collection Breakdown Table
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Monthly Precipitation & Collection Breakdown', margin, y);
  y += 4;

  // Table header
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setTextColor(248, 250, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);

  const colX = {
    month: margin + 3,
    rain: margin + 28,
    gross: margin + 58,
    usable: margin + 94,
    demand: margin + 128,
    bar: margin + 154,
  };
  doc.text('Month', colX.month, y + 4.8);
  doc.text('Rainfall (mm)', colX.rain, y + 4.8);
  doc.text('Gross (L)', colX.gross, y + 4.8);
  doc.text('Est. Usable (L)', colX.usable, y + 4.8);
  doc.text('Demand (L)', colX.demand, y + 4.8);
  doc.text('Profile', colX.bar, y + 4.8);
  y += 7;

  const maxUsable = Math.max(1, ...result.monthly_breakdown.map((m) => m.usable_litres));

  result.monthly_breakdown.forEach((row, idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, 6.5, 'F');
    }
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(row.month, colX.month, y + 4.5);
    doc.text(row.rainfall_mm.toFixed(1), colX.rain, y + 4.5);
    doc.text(Math.round(row.gross_litres).toLocaleString(), colX.gross, y + 4.5);
    doc.text(Math.round(row.usable_litres).toLocaleString(), colX.usable, y + 4.5);
    doc.text(Math.round(row.demand_litres).toLocaleString(), colX.demand, y + 4.5);

    const barLen = Math.max(1.5, (row.usable_litres / maxUsable) * 20);
    doc.setFillColor(14, 165, 233);
    doc.rect(colX.bar, y + 1.8, barLen, 2.8, 'F');

    y += 6.5;
  });

  y += 7;

  // Recommended Harvesting Method
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Recommended Harvesting Method', margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const methodLines = doc.splitTextToSize(safePdfText(result.harvesting_method), contentWidth);
  doc.text(methodLines, margin, y);
  y += methodLines.length * 4.2 + 4;

  // Engineering Assumptions & Disclaimer
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Calculation Formulas, Estimates & Water Quality Notes', margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);

  const notes = [
    `Formula: ${result.assumptions.formula}`,
    `System Loss: ${result.assumptions.system_loss_explanation}`,
    `Tank Sizing: ${result.assumptions.tank_sizing_basis}`,
    `Water Quality: ${result.assumptions.water_quality_note}`,
    `Cost Disclaimer: ${result.assumptions.cost_disclaimer}`,
  ];

  for (const note of notes) {
    const wrapped = doc.splitTextToSize(safePdfText(note), contentWidth);
    if (y + wrapped.length * 3.8 > 285) {
      doc.addPage();
      y = 18;
    }
    doc.text(wrapped, margin, y);
    y += wrapped.length * 3.8 + 1.5;
  }

  const slug = result.location_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'site';
  doc.save(`rainwise-report-${slug}.pdf`);
}
