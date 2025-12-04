// script.js
// Uses: acs_places.csv, parkboundaries.csv, vets.csv
// Assumes Live Server or similar (so CSV loading works).

document.addEventListener("DOMContentLoaded", () => {
  setUpTabs();
  loadAllData();
});

/* ---------------------------- Tabs ----------------------------------- */

function setUpTabs() {
  const buttons = document.querySelectorAll(".tab-button");
  const panels = document.querySelectorAll(".tab-panel");

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const tabId = btn.dataset.tab;

      buttons.forEach((b) => b.classList.remove("active"));
      panels.forEach((p) => p.classList.remove("active"));

      btn.classList.add("active");
      document.getElementById(tabId).classList.add("active");
    });
  });
}

/* ------------------------- Data loading ------------------------------- */

function loadAllData() {
  const acsPromise = d3.csv("acs_places.csv", (d) => {
    // Skip the descriptive second row
    if (d.GEO_ID === "Geography" || d.GEO_ID === "" || !d.GEO_ID) return null;

    return {
      geo: d.GEO_ID,
      name: d.NAME,
      population: +String(d.B01003_001E || "0").replace(/,/g, "")
    };
  });

  const parksPromise = d3.csv("parkboundaries.csv", (d) => {
    return {
      name: d.UNITNAME,
      subtype: d.SUBTYPE,
      area: +String(d.Shape__Area || "0")
    };
  });

  const vetsPromise = d3.csv("vets.csv", (d) => {
    return {
      areaName: d["Geographic Area Name (NAME)"],
      empSize: d["Meaning of Employment size of establishments code (EMPSZES_LABEL)"],
      establishments: +String(d["Number of establishments (ESTAB)"] || "0").replace(
        /,/g,
        ""
      )
    };
  });

  Promise.all([acsPromise, parksPromise, vetsPromise]).then(
    ([acsRaw, parksRaw, vetsRaw]) => {
      const acs = acsRaw.filter((d) => d !== null && d.population > 0);
      const parks = parksRaw.filter((d) => Number.isFinite(d.area) && d.area > 0);
      const vets = vetsRaw.filter(
        (d) => d.areaName && d.establishments > 0 && d.empSize
      );

      buildDashboard(acs, parks, vets);
    }
  );
}

/* -------------------- High-level dashboard --------------------------- */

function buildDashboard(acs, parks, vets) {
  // Cities + happiness
  const meterAPI = createCatMeter();
  drawCityGrid(acs, meterAPI.update);

  // Parks
  drawParkForest(parks);

  // Vets
  drawVetBars(vets);
}

/* ------------------- Viz 1: City grid + meter ------------------------ */

function drawCityGrid(acsData, updateMeter) {
  // Keep “place” level geos only (start with 1600…) and avoid the huge California total
  const places = acsData.filter((d) => d.geo.startsWith("1600000US"));
  const data = places.slice(0, 80); // top 80 to keep the grid manageable

  const cols = 10;
  const cellSize = 60;
  const width = cols * cellSize + 80;
  const rows = Math.ceil(data.length / cols);
  const height = rows * cellSize + 80;

  const svg = d3
    .select("#cityGrid")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`);

  const maxPop = d3.max(data, (d) => d.population);
  const sizeScale = d3.scaleSqrt().domain([0, maxPop]).range([14, 34]);
  const opacityScale = d3
    .scaleSqrt()
    .domain([0, maxPop])
    .range([0.4, 1.0]);

  // Tooltip
  const tooltip = d3
    .select("body")
    .append("div")
    .attr("class", "tooltip");

  const nodes = svg
    .selectAll(".cat-node")
    .data(data)
    .enter()
    .append("g")
    .attr("class", "cat-node")
    .attr("transform", (d, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = 60 + col * cellSize;
      const y = 50 + row * cellSize;
      return `translate(${x},${y})`;
    });

  nodes
    .append("circle")
    .attr("r", (d) => sizeScale(d.population))
    .attr("fill", "#ffe6f5")
    .attr("stroke", "#ffb6ce")
    .attr("stroke-width", 2)
    .attr("opacity", (d) => opacityScale(d.population));

  nodes
    .append("text")
    .text("🐱")
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "central")
    .style("font-size", (d) => sizeScale(d.population) * 1.5 + "px");

  nodes
    .on("mouseover", (event, d) => {
      tooltip
        .style("opacity", 1)
        .html(
          `<strong>${d.name}</strong><br/>Population: ${d.population.toLocaleString()}`
        )
        .style("left", event.clientX + "px")
        .style("top", event.clientY - 12 + "px");
    })
    .on("mousemove", (event) => {
      tooltip
        .style("left", event.clientX + "px")
        .style("top", event.clientY - 12 + "px");
    })
    .on("mouseout", () => {
      tooltip.style("opacity", 0);
    })
    .on("click", (_, d) => {
      const happiness = computeHappinessScore(d.population);
      updateMeter(d.name, d.population, happiness);
    });
}

function computeHappinessScore(pop) {
  // Simple, made-up scoring just to make the face react
  let base;
  if (pop < 20000) base = 60;
  else if (pop < 100000) base = 82;
  else if (pop < 500000) base = 90;
  else base = 70;

  const jitter = (Math.random() - 0.5) * 8;
  return Math.max(0, Math.min(100, base + jitter));
}

function createCatMeter() {
  const width = 260;
  const height = 260;

  const svg = d3
    .select("#catMeter")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`);

  // Face base
  const face = svg
    .append("circle")
    .attr("cx", width / 2)
    .attr("cy", height / 2 + 10)
    .attr("r", 80)
    .attr("fill", "#ffe5f2");

  // Ears
  const ears = svg.append("g").attr("fill", "#ffd0e6");
  ears
    .append("polygon")
    .attr("points", "110,60 130,20 150,60");
  ears
    .append("polygon")
    .attr("points", "170,60 190,20 210,60");

  // Eyes
  const leftEye = svg
    .append("circle")
    .attr("cx", 120)
    .attr("cy", 130)
    .attr("r", 7)
    .attr("fill", "#4b3a41");

  const rightEye = svg
    .append("circle")
    .attr("cx", 190)
    .attr("cy", 130)
    .attr("r", 7)
    .attr("fill", "#4b3a41");

  // Cheeks
  const leftCheek = svg
    .append("circle")
    .attr("cx", 115)
    .attr("cy", 150)
    .attr("r", 8)
    .attr("fill", "#ffc3d8");
  const rightCheek = svg
    .append("circle")
    .attr("cx", 195)
    .attr("cy", 150)
    .attr("r", 8)
    .attr("fill", "#ffc3d8");

  // Nose
  svg
    .append("polygon")
    .attr("points", "155,140 160,148 150,148")
    .attr("fill", "#ff8aa5");

  // Mouth (curved)
  const mouth = svg
    .append("path")
    .attr("d", "M 130 168 Q 160 176 190 168")
    .attr("stroke", "#4b3a41")
    .attr("stroke-width", 3)
    .attr("fill", "none")
    .attr("stroke-linecap", "round");

  function update(name, population, score) {
    const t = d3.transition().duration(650).ease(d3.easeBackOut);

    // Map score → curvature + blush + eye height
    const curve = d3.scaleLinear().domain([0, 50, 100]).range([190, 176, 164])(
      score
    );

    mouth
      .transition(t)
      .attr("d", `M 130 168 Q 160 ${curve} 190 168`);

    const eyeYOffset = d3.scaleLinear().domain([0, 100]).range([6, -4])(score);

    leftEye
      .transition(t)
      .attr("cy", 130 + eyeYOffset);
    rightEye
      .transition(t)
      .attr("cy", 130 + eyeYOffset);

    const cheekR = d3.scaleLinear().domain([0, 100]).range([5, 11])(score);
    leftCheek.transition(t).attr("r", cheekR);
    rightCheek.transition(t).attr("r", cheekR);

    const faceColorScale = d3
      .scaleLinear()
      .domain([0, 50, 100])
      .range(["#ffd6d6", "#ffe5f2", "#ffe9ff"]);
    face.transition(t).attr("fill", faceColorScale(score));

    const text = document.getElementById("catMeterText");
    if (text) {
      text.textContent = `${name}: lifestyle score ${score.toFixed(
        1
      )}/100 (population ${population.toLocaleString()})`;
    }
  }

  return { update };
}

/* ------------------- Viz 2: Park Forest ------------------------------- */

function drawParkForest(parksData) {
  // Take top 12 largest parks
  const sorted = parksData
    .slice()
    .sort((a, b) => b.area - a.area)
    .slice(0, 12);

  const width = 800;
  const height = 380;
  const margin = { top: 30, right: 80, bottom: 40, left: 180 };

  const svg = d3
    .select("#parkForest")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`);

  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;

  const x = d3
    .scaleLinear()
    .domain([0, d3.max(sorted, (d) => d.area)])
    .nice()
    .range([0, innerWidth]);

  const y = d3
    .scaleBand()
    .domain(sorted.map((d) => d.name))
    .range([0, innerHeight])
    .padding(0.25);

  const g = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  // Bars
  g.selectAll("rect")
    .data(sorted)
    .enter()
    .append("rect")
    .attr("x", 0)
    .attr("y", (d) => y(d.name))
    .attr("height", y.bandwidth())
    .attr("rx", 14)
    .attr("fill", "#c4f3cb")
    .attr("width", 0)
    .transition()
    .duration(800)
    .delay((_, i) => i * 60)
    .attr("width", (d) => x(d.area));

  // Tree emojis on bar ends
  g.selectAll(".tree-emoji")
    .data(sorted)
    .enter()
    .append("text")
    .attr("class", "tree-emoji")
    .attr("x", (d) => x(d.area) + 12)
    .attr("y", (d) => y(d.name) + y.bandwidth() / 2 + 5)
    .text("🌳")
    .style("font-size", "1.1rem")
    .style("opacity", 0)
    .transition()
    .duration(650)
    .delay((_, i) => 400 + i * 70)
    .style("opacity", 1);

  const axisY = d3.axisLeft(y).tickSize(0);
  g.append("g")
    .attr("class", "axis-y")
    .call(axisY)
    .selectAll("text")
    .style("font-size", "0.8rem")
    .style("fill", "#6e5f65");

  g.select(".axis-y").selectAll("path,line").remove();

  const axisX = d3
    .axisBottom(x)
    .ticks(4)
    .tickFormat((d) => (d / 1_000_000).toFixed(1) + "M m²");

  g.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(axisX)
    .selectAll("text")
    .style("font-size", "0.8rem")
    .style("fill", "#7b6c72");

  g.selectAll("line,path").attr("stroke", "#f3dbe7");

  g.append("text")
    .attr("x", innerWidth / 2)
    .attr("y", innerHeight + 32)
    .attr("text-anchor", "middle")
    .text("Approximate park area (square meters)")
    .style("font-size", "0.8rem")
    .style("fill", "#927c85");
}

/* ------------------- Viz 3: Vet bar chart ---------------------------- */

function drawVetBars(vetData) {
  // Group by employment size label
  const grouped = d3
    .rollups(
      vetData,
      (v) => d3.sum(v, (d) => d.establishments),
      (d) => d.empSize
    )
    .map(([empSize, total]) => ({ empSize, total }))
    .sort((a, b) => a.total - b.total);

  const width = 800;
  const height = 380;
  const margin = { top: 30, right: 40, bottom: 70, left: 80 };

  const svg = d3
    .select("#vetBars")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`);

  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;

  const x = d3
    .scaleBand()
    .domain(grouped.map((d) => d.empSize))
    .range([0, innerWidth])
    .padding(0.3);

  const y = d3
    .scaleLinear()
    .domain([0, d3.max(grouped, (d) => d.total)])
    .nice()
    .range([innerHeight, 0]);

  const g = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const pastel = d3
    .scaleLinear()
    .domain([0, grouped.length - 1])
    .range(["#ffd0e6", "#c3e7ff"]);

  g.selectAll(".vet-bar")
    .data(grouped)
    .enter()
    .append("rect")
    .attr("class", "vet-bar")
    .attr("x", (d) => x(d.empSize))
    .attr("width", x.bandwidth())
    .attr("y", innerHeight)
    .attr("height", 0)
    .attr("rx", 14)
    .attr("fill", (_, i) => pastel(i))
    .transition()
    .duration(900)
    .delay((_, i) => i * 80)
    .attr("y", (d) => y(d.total))
    .attr("height", (d) => innerHeight - y(d.total));

  // Little hearts on top of bars
  g.selectAll(".vet-heart")
    .data(grouped)
    .enter()
    .append("text")
    .attr("class", "vet-heart")
    .attr("x", (d) => x(d.empSize) + x.bandwidth() / 2)
    .attr("y", (d) => y(d.total) - 8)
    .attr("text-anchor", "middle")
    .text("💗")
    .style("opacity", 0)
    .transition()
    .duration(700)
    .delay((_, i) => 400 + i * 90)
    .style("opacity", 1);

  const axisX = d3.axisBottom(x).tickFormat((d) => d.replace("establishments", "est."));
  g.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(axisX)
    .selectAll("text")
    .style("font-size", "0.75rem")
    .style("fill", "#7a6c72")
    .attr("text-anchor", "end")
    .attr("transform", "rotate(-25)");

  const axisY = d3
    .axisLeft(y)
    .ticks(5)
    .tickFormat((d) => d.toLocaleString());

  g.append("g")
    .call(axisY)
    .selectAll("text")
    .style("font-size", "0.8rem")
    .style("fill", "#7a6c72");

  g.selectAll("line,path").attr("stroke", "#f3dbe7");

  g.append("text")
    .attr("x", innerWidth / 2)
    .attr("y", innerHeight + 56)
    .attr("text-anchor", "middle")
    .text("Number of veterinary establishments in California (by employment size)")
    .style("font-size", "0.8rem")
    .style("fill", "#927c85");
}
