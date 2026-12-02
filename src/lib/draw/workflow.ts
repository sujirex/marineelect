/** Workflow diagram: data entry → calculations → findings. */
export const workflow = `<svg viewBox="0 0 760 250" class="flow" role="img" aria-label="Workflow: vessel and boards, then generators and consumers, then the load analysis, generator plan, cables and fault level, then operation records">
  <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="ah" /></marker></defs>
  <rect x="10" y="20" width="150" height="54" rx="10" class="bx k" /><text x="85" y="43" text-anchor="middle">1 · Vessel &amp; boards</text><text x="85" y="61" text-anchor="middle" class="sm">particulars, tree, transformers</text>
  <rect x="10" y="100" width="150" height="54" rx="10" class="bx k" /><text x="85" y="123" text-anchor="middle">2 · Generators</text><text x="85" y="141" text-anchor="middle" class="sm">kVA, pf, x′d, x″d</text>
  <rect x="10" y="180" width="150" height="54" rx="10" class="bx k" /><text x="85" y="203" text-anchor="middle">3 · Consumers</text><text x="85" y="221" text-anchor="middle" class="sm">kW, η, pf, use per condition</text>
  <rect x="230" y="60" width="170" height="54" rx="10" class="bx" /><text x="315" y="83" text-anchor="middle">Load analysis</text><text x="315" y="101" text-anchor="middle" class="sm">demand per condition</text>
  <rect x="230" y="150" width="170" height="54" rx="10" class="bx" /><text x="315" y="173" text-anchor="middle">4 · Cables</text><text x="315" y="191" text-anchor="middle" class="sm">size, length, route, IR</text>
  <rect x="470" y="20" width="130" height="46" rx="10" class="bx" /><text x="535" y="48" text-anchor="middle">Generator plan</text>
  <rect x="470" y="86" width="130" height="46" rx="10" class="bx" /><text x="535" y="114" text-anchor="middle">Fault level</text>
  <rect x="470" y="152" width="130" height="46" rx="10" class="bx" /><text x="535" y="180" text-anchor="middle">Cable checks</text>
  <rect x="640" y="60" width="110" height="120" rx="10" class="bx k" /><text x="695" y="96" text-anchor="middle">Findings</text><text x="695" y="116" text-anchor="middle" class="sm">fleet overview</text><text x="695" y="134" text-anchor="middle" class="sm">single-line</text><text x="695" y="152" text-anchor="middle" class="sm">diagram</text>
  <path d="M160,47 H195 V87 H228" class="ar" /><path d="M160,127 H195 V87" class="ar" style="marker-end:none" /><path d="M160,207 H195 V87" class="ar" style="marker-end:none" />
  <path d="M400,87 H435 V43 H468" class="ar" /><path d="M400,87 H435 V109 H468" class="ar" /><path d="M400,177 H468" class="ar" /><path d="M435,109 V165" class="ar" style="marker-end:none" />
  <path d="M600,43 H620 V100 H638" class="ar" /><path d="M600,109 H638" class="ar" /><path d="M600,175 H620 V140 H638" class="ar" />
  <text x="380" y="244" text-anchor="middle" class="sm">Operation alongside: alarms &amp; faults · maintenance &amp; surveys · daily log (compared with the load analysis)</text></svg>`;
