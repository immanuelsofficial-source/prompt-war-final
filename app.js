// Main Application Controller for AETHER-DMSP (PromptWars x TechSpark)

(function () {
  const state = {
    scenarioId: "flood",
    scenario: null,
    imageryMode: "optical",
    temporalPct: 65,
    layers: {
      detections: true,
      damage: true,
      roads: true,
      routes: true,
      facilities: true,
      population: false,
      uavPath: true
    },
    activeFilters: new Set(["all", "person", "vehicle", "building", "affected_area"]),
    calibration: {
      pitchDeg: -48,
      focalLengthMm: 24,
      altM: 118,
      noiseSigmaM: 2.4
    },
    records: [],
    geoMetrics: null,
    plans: [],
    dispatchedZones: new Set(),
    frame: 0,
    isPlaying: true,
    showBoxes: true,
    selectedDetectionId: null,
    customMediaUrl: null,
    customMediaType: null,
    customImageObj: null,
    isPipelineRunning: false
  };

  // DOM References
  const el = {
    scenarioSelect: document.getElementById("scenarioSelect"),
    agentStatusText: document.getElementById("agentStatusText"),
    edgeTelemetryPill: document.getElementById("edgeTelemetryPill"),
    geoErrorPill: document.getElementById("geoErrorPill"),
    runAgentsBtn: document.getElementById("runAgentsBtn"),

    imageryBtns: document.querySelectorAll("#imageryModeGroup .seg-btn"),
    temporalSlider: document.getElementById("temporalSlider"),
    temporalPctLabel: document.getElementById("temporalPctLabel"),

    layerDetections: document.getElementById("layerDetections"),
    layerDamage: document.getElementById("layerDamage"),
    layerRoads: document.getElementById("layerRoads"),
    layerRoutes: document.getElementById("layerRoutes"),
    layerFacilities: document.getElementById("layerFacilities"),
    layerPopulation: document.getElementById("layerPopulation"),
    layerUavPath: document.getElementById("layerUavPath"),
    filterChips: document.querySelectorAll("#classFilterChips .filter-chip"),

    telemLatLon: document.getElementById("telemLatLon"),
    telemAlt: document.getElementById("telemAlt"),
    telemOrient: document.getElementById("telemOrient"),
    telemIntrinsics: document.getElementById("telemIntrinsics"),
    telemPower: document.getElementById("telemPower"),

    customMediaInput: document.getElementById("customMediaInput"),
    resetMediaBtn: document.getElementById("resetMediaBtn"),
    customVideoElement: document.getElementById("customVideoElement"),
    customOverlayCanvas: document.getElementById("customOverlayCanvas"),

    kpiPeople: document.getElementById("kpiPeople"),
    kpiBuildings: document.getElementById("kpiBuildings"),
    kpiVehicles: document.getElementById("kpiVehicles"),
    kpiBlockedRoads: document.getElementById("kpiBlockedRoads"),
    kpiMpe: document.getElementById("kpiMpe"),

    stageTabs: document.querySelectorAll(".stage-tab"),
    viewSplit: document.getElementById("viewSplit"),
    viewGeoref: document.getElementById("viewGeoref"),
    viewRecords: document.getElementById("viewRecords"),

    gisMapCanvas: document.getElementById("gisMapCanvas"),
    mapCoordReadout: document.getElementById("mapCoordReadout"),
    mapTooltip: document.getElementById("mapTooltip"),
    zoomInBtn: document.getElementById("zoomInBtn"),
    zoomOutBtn: document.getElementById("zoomOutBtn"),
    resetMapBtn: document.getElementById("resetMapBtn"),

    uavVideoCanvas: document.getElementById("uavVideoCanvas"),
    videoMetaLine: document.getElementById("videoMetaLine"),
    playPauseVideoBtn: document.getElementById("playPauseVideoBtn"),
    toggleBboxBtn: document.getElementById("toggleBboxBtn"),
    videoScrubber: document.getElementById("videoScrubber"),
    videoTimeLabel: document.getElementById("videoTimeLabel"),

    calPitch: document.getElementById("calPitch"),
    calFocal: document.getElementById("calFocal"),
    calAlt: document.getElementById("calAlt"),
    calNoise: document.getElementById("calNoise"),
    calPitchVal: document.getElementById("calPitchVal"),
    calFocalVal: document.getElementById("calFocalVal"),
    calAltVal: document.getElementById("calAltVal"),
    calNoiseVal: document.getElementById("calNoiseVal"),
    evalMpe: document.getElementById("evalMpe"),
    evalRmse: document.getElementById("evalRmse"),
    evalMax: document.getElementById("evalMax"),
    evalPct: document.getElementById("evalPct"),
    accuracyPassBadge: document.getElementById("accuracyPassBadge"),
    errorChartCanvas: document.getElementById("errorChartCanvas"),

    recordSearchInput: document.getElementById("recordSearchInput"),
    recordsTableBody: document.getElementById("recordsTableBody"),
    exportGeoJsonBtn: document.getElementById("exportGeoJsonBtn"),
    exportCsvBtn: document.getElementById("exportCsvBtn"),
    previewGeoJsonBtn: document.getElementById("previewGeoJsonBtn"),

    agentPipelineList: document.getElementById("agentPipelineList"),
    agentConsoleLog: document.getElementById("agentConsoleLog"),
    traceStepCounter: document.getElementById("traceStepCounter"),
    planCountBadge: document.getElementById("planCountBadge"),
    recommendationsList: document.getElementById("recommendationsList"),

    openArchitectureBtn: document.getElementById("openArchitectureBtn"),
    openGlossaryBtn: document.getElementById("openGlossaryBtn"),
    architectureModal: document.getElementById("architectureModal"),
    glossaryModal: document.getElementById("glossaryModal"),
    geoJsonModal: document.getElementById("geoJsonModal"),
    glossaryGrid: document.getElementById("glossaryGrid"),
    geoJsonPreviewCode: document.getElementById("geoJsonPreviewCode"),
    toastBanner: document.getElementById("toastBanner")
  };

  let toastTimer = null;
  function showToast(msg) {
    if (!el.toastBanner) return;
    el.toastBanner.textContent = msg;
    el.toastBanner.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toastBanner.classList.add("hidden");
    }, 2800);
  }

  function cloneScenario(id) {
    return JSON.parse(JSON.stringify(window.DISASTER_SCENARIOS[id]));
  }

  function loadScenario(id) {
    state.scenarioId = id;
    state.scenario = cloneScenario(id);
    state.dispatchedZones.clear();
    state.selectedDetectionId = null;
    state.frame = 0;
    el.videoScrubber.value = 0;

    // Sync calibrator sliders to scenario defaults
    state.calibration = {
      pitchDeg: state.scenario.uavBase.pitchDeg,
      focalLengthMm: state.scenario.intrinsics.focalLengthMm,
      altM: state.scenario.uavBase.altM,
      noiseSigmaM: state.scenario.uavBase.noiseSigmaM
    };
    el.calPitch.value = state.calibration.pitchDeg;
    el.calFocal.value = state.calibration.focalLengthMm;
    el.calAlt.value = state.calibration.altM;
    el.calNoise.value = state.calibration.noiseSigmaM;

    window.MapEngine.resetView();
    recomputeAll(true);
  }

  function recomputeAll(logReset = false) {
    // 1. Georeferencing projection + error metrics
    const geoRes = window.GeoEngine.evaluateGeoreferencing(state.scenario, state.calibration);
    state.records = geoRes.records;
    state.geoMetrics = geoRes.metrics;

    // 2. Multi-agent planning
    const agentRes = window.AgentPipeline.computePlans(
      state.scenario,
      state.records,
      state.geoMetrics,
      state.dispatchedZones
    );
    state.plans = agentRes.zonePlans;

    if (logReset) {
      el.agentConsoleLog.innerHTML = "";
      window.AgentPipeline.renderPipelineCards(el.agentPipelineList, -1, true);
      agentRes.logs.forEach((l) => {
        window.AgentPipeline.appendConsoleLog(el.agentConsoleLog, l.agent, l.msg, "log-ok");
      });
      el.traceStepCounter.textContent = "5/5 COMPLETE";
    }

    updateUiMetrics();
    renderRecommendations();
    renderRecordsTable();
    updateGeorefView();
  }

  function updateUiMetrics() {
    const recs = state.records;
    const people = recs.filter((r) => r.object_class === "person").length;
    const buildings = recs.filter((r) => r.object_class === "building").length;
    const vehicles = recs.filter((r) => r.object_class === "vehicle").length;
    const blocked = state.scenario.roads.filter((r) => r.status === "blocked").length;

    el.kpiPeople.textContent = people;
    el.kpiBuildings.textContent = buildings;
    el.kpiVehicles.textContent = vehicles;
    el.kpiBlockedRoads.textContent = blocked;

    const m = state.geoMetrics;
    el.kpiMpe.textContent = `${m.mpe.toFixed(1)} m`;
    el.kpiMpe.className = `kpi-value ${m.passesTarget ? "text-ok" : "text-danger"}`;

    el.geoErrorPill.textContent = `MPE: ${m.mpe.toFixed(1)}m / ≤10m ${m.passesTarget ? "PASS" : "FAIL"}`;
    el.geoErrorPill.style.color = m.passesTarget ? "var(--status-ok)" : "var(--status-danger)";
    el.geoErrorPill.style.background = m.passesTarget ? "var(--status-ok-bg)" : "var(--status-danger-bg)";
    el.geoErrorPill.style.borderColor = m.passesTarget ? "rgba(5,150,105,0.22)" : "rgba(220,38,38,0.25)";

    el.telemIntrinsics.textContent = `${state.calibration.focalLengthMm}mm · ${state.scenario.intrinsics.imageWidthPx}×${state.scenario.intrinsics.imageHeightPx}`;
  }

  function updateGeorefView() {
    el.calPitchVal.textContent = `${state.calibration.pitchDeg}°`;
    el.calFocalVal.textContent = `${state.calibration.focalLengthMm} mm`;
    el.calAltVal.textContent = `${state.calibration.altM} m`;
    el.calNoiseVal.textContent = `${state.calibration.noiseSigmaM.toFixed(1)} m`;

    const m = state.geoMetrics;
    el.evalMpe.textContent = `${m.mpe.toFixed(2)} m`;
    el.evalRmse.textContent = `${m.rmse.toFixed(2)} m`;
    el.evalMax.textContent = `${m.maxErr.toFixed(2)} m`;
    el.evalPct.textContent = `${m.withinTargetPct}%`;

    el.accuracyPassBadge.textContent = m.passesTarget ? "PASS (≤ 10m)" : "EXCEEDS 10m";
    el.accuracyPassBadge.className = `badge ${m.passesTarget ? "" : "badge-fail"}`;

    window.GeoEngine.drawErrorChart(el.errorChartCanvas, state.records);
  }

  function renderRecommendations() {
    el.planCountBadge.textContent = `${state.plans.length} ZONES`;
    el.recommendationsList.innerHTML = state.plans
      .map((p) => {
        const prioClass = p.priorityTier === "HIGH" ? "prio-high" : p.priorityTier === "MEDIUM" ? "prio-med" : "";
        const dispClass = p.dispatched ? "dispatched" : "";
        return `
          <div class="rec-card ${prioClass} ${dispClass}">
            <div class="rec-header">
              <span class="rec-title">${p.zoneName}</span>
              <span class="rec-priority">${p.priorityTier} · ${p.score}/100</span>
            </div>
            <div class="rec-action">${p.actionText}</div>
            <div class="rec-why"><strong>AI Rationale:</strong> ${p.whyText}</div>
            <div class="rec-footer">
              <span class="rec-route-tag mono">${p.routeTag}</span>
              <button class="btn btn-xs ${p.dispatched ? "btn-ghost" : "btn-primary"} dispatch-btn" data-zone="${p.zoneId}">
                ${p.dispatched ? "✓ Dispatched" : "Dispatch Unit"}
              </button>
            </div>
          </div>
        `;
      })
      .join("");

    el.recommendationsList.querySelectorAll(".dispatch-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zid = btn.dataset.zone;
        if (state.dispatchedZones.has(zid)) state.dispatchedZones.delete(zid);
        else state.dispatchedZones.add(zid);
        const plan = state.plans.find((x) => x.zoneId === zid);
        if (plan) {
          const confirmed = state.dispatchedZones.has(zid);
          window.AgentPipeline.appendConsoleLog(
            el.agentConsoleLog,
            "Dispatch",
            confirmed
              ? `Confirmed unit dispatch to ${plan.zoneName}.`
              : `Recalled dispatch hold for ${plan.zoneName}.`,
            "log-warn"
          );
          showToast(confirmed ? `✓ Unit dispatched to ${plan.zoneName}` : `Dispatch hold recalled for ${plan.zoneName}`);
        }
        recomputeAll(false);
      });
    });
  }

  function renderRecordsTable() {
    const query = (el.recordSearchInput.value || "").trim().toLowerCase();
    const rows = state.records.filter((r) => {
      const matchesFilter = state.activeFilters.has("all") || state.activeFilters.has(r.object_class);
      const matchesSearch =
        !query ||
        r.id.toLowerCase().includes(query) ||
        r.object_class.toLowerCase().includes(query) ||
        r.label.toLowerCase().includes(query) ||
        r.zoneId.toLowerCase().includes(query);
      return matchesFilter && matchesSearch;
    });

    el.recordsTableBody.innerHTML = rows
      .map((r) => `
        <tr data-id="${r.id}">
          <td class="mono">${r.id}</td>
          <td><span class="tag">${r.object_class}</span></td>
          <td class="mono">[${r.bbox.join(", ")}]</td>
          <td class="mono">${r.estLat.toFixed(5)}, ${r.estLon.toFixed(5)}</td>
          <td class="mono">${r.altitudeM}</td>
          <td class="mono">${r.timestamp}</td>
          <td>${r.damage}</td>
          <td class="mono">${(r.confidence * 100).toFixed(0)}%</td>
          <td class="mono" style="color:${r.positionalErrorM <= 10 ? "var(--status-ok)" : "var(--status-danger)"};font-weight:600">${r.positionalErrorM} m</td>
        </tr>
      `)
      .join("");

    el.recordsTableBody.querySelectorAll("tr").forEach((tr) => {
      tr.addEventListener("click", () => {
        const det = state.records.find((r) => r.id === tr.dataset.id);
        if (!det) return;
        state.selectedDetectionId = det.id;
        state.frame = Math.round((det.frameStart + det.frameEnd) / 2);
        el.videoScrubber.value = state.frame;
        switchTab("split");
      });
    });
  }

  function switchTab(viewName) {
    el.stageTabs.forEach((t) => t.classList.toggle("active", t.dataset.view === viewName));
    el.viewSplit.classList.toggle("active", viewName === "split");
    el.viewGeoref.classList.toggle("active", viewName === "georef");
    el.viewRecords.classList.toggle("active", viewName === "records");
    if (viewName === "georef") {
      setTimeout(() => window.GeoEngine.drawErrorChart(el.errorChartCanvas, state.records), 20);
    }
  }

  // Animated 5-Agent Pipeline Runner
  async function runAnimatedPipeline() {
    if (state.isPipelineRunning) return;
    state.isPipelineRunning = true;
    el.runAgentsBtn.disabled = true;
    el.agentStatusText.textContent = "Agents Executing...";
    el.agentConsoleLog.innerHTML = "";

    const geoRes = window.GeoEngine.evaluateGeoreferencing(state.scenario, state.calibration);
    state.records = geoRes.records;
    state.geoMetrics = geoRes.metrics;
    const agentRes = window.AgentPipeline.computePlans(
      state.scenario,
      state.records,
      state.geoMetrics,
      state.dispatchedZones
    );

    for (let i = 0; i < window.AgentPipeline.AGENT_DEFS.length; i++) {
      window.AgentPipeline.renderPipelineCards(el.agentPipelineList, i, false);
      el.traceStepCounter.textContent = `STEP ${i + 1}/5`;
      const logItem = agentRes.logs[i];
      window.AgentPipeline.appendConsoleLog(el.agentConsoleLog, logItem.agent, logItem.msg, "log-ok");
      await new Promise((res) => setTimeout(res, 520));
    }

    window.AgentPipeline.renderPipelineCards(el.agentPipelineList, -1, true);
    state.plans = agentRes.zonePlans;
    el.traceStepCounter.textContent = "5/5 COMPLETE";
    el.agentStatusText.textContent = "5 Agents Synchronized";
    updateUiMetrics();
    renderRecommendations();
    renderRecordsTable();
    state.isPipelineRunning = false;
    el.runAgentsBtn.disabled = false;
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function bindEvents() {
    el.scenarioSelect.addEventListener("change", (e) => loadScenario(e.target.value));
    el.runAgentsBtn.addEventListener("click", runAnimatedPipeline);

    // Imagery mode
    el.imageryBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        el.imageryBtns.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.imageryMode = btn.dataset.mode;
      });
    });

    // Temporal Pre/Post Slider
    el.temporalSlider.addEventListener("input", (e) => {
      state.temporalPct = Number(e.target.value);
      el.temporalPctLabel.textContent = `${state.temporalPct}% Post`;
    });

    // Layer Toggles
    const layerMap = [
      [el.layerDetections, "detections"],
      [el.layerDamage, "damage"],
      [el.layerRoads, "roads"],
      [el.layerRoutes, "routes"],
      [el.layerFacilities, "facilities"],
      [el.layerPopulation, "population"],
      [el.layerUavPath, "uavPath"]
    ];
    layerMap.forEach(([checkbox, key]) => {
      checkbox.addEventListener("change", () => {
        state.layers[key] = checkbox.checked;
      });
    });

    // Class Filter Chips
    el.filterChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        const cls = chip.dataset.class;
        if (cls === "all") {
          const makeAll = !state.activeFilters.has("all");
          state.activeFilters.clear();
          if (makeAll) {
            ["all", "person", "vehicle", "building", "affected_area"].forEach((c) => state.activeFilters.add(c));
          }
          el.filterChips.forEach((c) => c.classList.toggle("active", makeAll));
        } else {
          state.activeFilters.delete("all");
          if (state.activeFilters.has(cls)) state.activeFilters.delete(cls);
          else state.activeFilters.add(cls);

          const specific = ["person", "vehicle", "building", "affected_area"];
          if (specific.every((s) => state.activeFilters.has(s))) state.activeFilters.add("all");

          el.filterChips.forEach((c) => {
            c.classList.toggle("active", state.activeFilters.has(c.dataset.class));
          });
        }
        renderRecordsTable();
      });
    });

    // Stage Tabs
    el.stageTabs.forEach((tab) => {
      tab.addEventListener("click", () => switchTab(tab.dataset.view));
    });

    // Map Zoom & Interactions
    el.zoomInBtn.addEventListener("click", () => window.MapEngine.zoomIn());
    el.zoomOutBtn.addEventListener("click", () => window.MapEngine.zoomOut());
    el.resetMapBtn.addEventListener("click", () => window.MapEngine.resetView());

    window.MapEngine.attachInteractions(
      el.gisMapCanvas,
      () => state,
      {
        onCursorMove: (lat, lon) => {
          el.mapCoordReadout.textContent = `Cursor: ${lat.toFixed(5)}° N, ${lon.toFixed(5)}° E`;
        },
        onHover: (hit, mx, my) => {
          if (!hit) {
            el.mapTooltip.classList.add("hidden");
            el.gisMapCanvas.style.cursor = "grab";
            return;
          }
          el.gisMapCanvas.style.cursor = "pointer";
          el.mapTooltip.classList.remove("hidden");
          el.mapTooltip.style.left = `${Math.min(el.gisMapCanvas.clientWidth - 220, mx + 14)}px`;
          el.mapTooltip.style.top = `${Math.max(10, my - 12)}px`;

          if (hit.type === "detection") {
            const d = hit.item;
            el.mapTooltip.innerHTML = `<strong>${d.id} · ${d.object_class.toUpperCase()}</strong><br>${d.label}<br><span class="mono">${d.estLat.toFixed(5)}, ${d.estLon.toFixed(5)}</span><br>Damage: ${d.damage} · Error: ${d.positionalErrorM} m<br><em>Click to jump UAV frame</em>`;
          } else if (hit.type === "facility") {
            const f = hit.item;
            el.mapTooltip.innerHTML = `<strong>${f.name}</strong><br>${f.resources}`;
          } else if (hit.type === "road") {
            const r = hit.item;
            el.mapTooltip.innerHTML = `<strong>${r.name} (${r.id})</strong><br>Status: <b>${r.status.toUpperCase()}</b> (${r.lengthKm} km)<br><em>Click to toggle Passable / Blocked</em>`;
          }
        },
        onClickHit: (hit) => {
          if (hit.type === "detection") {
            state.selectedDetectionId = hit.item.id;
            state.frame = Math.round((hit.item.frameStart + hit.item.frameEnd) / 2);
            el.videoScrubber.value = state.frame;
          } else if (hit.type === "road") {
            const road = hit.item;
            road.status = road.status === "blocked" ? "passable" : "blocked";
            window.AgentPipeline.appendConsoleLog(
              el.agentConsoleLog,
              "Spatial",
              `Road ${road.name} (${road.id}) marked ${road.status.toUpperCase()}. Recomputing routes...`,
              "log-warn"
            );
            showToast(`Road ${road.name} → ${road.status.toUpperCase()} (AI routes updated)`);
            recomputeAll(false);
          }
        }
      }
    );

    // Video Controls
    el.playPauseVideoBtn.addEventListener("click", () => {
      state.isPlaying = !state.isPlaying;
      el.playPauseVideoBtn.textContent = state.isPlaying ? "❚❚ Pause" : "▶ Play";
      if (state.customMediaType === "video") {
        if (state.isPlaying) el.customVideoElement.play();
        else el.customVideoElement.pause();
      }
    });

    el.toggleBboxBtn.addEventListener("click", () => {
      state.showBoxes = !state.showBoxes;
      el.toggleBboxBtn.textContent = state.showBoxes ? "Boxes ON" : "Boxes OFF";
      el.toggleBboxBtn.classList.toggle("active", state.showBoxes);
    });

    el.videoScrubber.addEventListener("input", (e) => {
      state.frame = Number(e.target.value);
    });

    // Georeferencing Calibrator Sliders
    [el.calPitch, el.calFocal, el.calAlt, el.calNoise].forEach((input) => {
      input.addEventListener("input", () => {
        state.calibration.pitchDeg = Number(el.calPitch.value);
        state.calibration.focalLengthMm = Number(el.calFocal.value);
        state.calibration.altM = Number(el.calAlt.value);
        state.calibration.noiseSigmaM = Number(el.calNoise.value);
        recomputeAll(false);
      });
    });

    // Table Search & Exports
    el.recordSearchInput.addEventListener("input", renderRecordsTable);
    el.exportGeoJsonBtn.addEventListener("click", () => {
      const gj = window.GeoEngine.buildGeoJson(state.scenario, state.records);
      downloadFile(`${state.scenario.id}_detections.geojson`, JSON.stringify(gj, null, 2), "application/geo+json");
      showToast(`⬇ Exported ${state.records.length} detections to GeoJSON`);
    });
    el.exportCsvBtn.addEventListener("click", () => {
      const csv = window.GeoEngine.buildCsv(state.records);
      downloadFile(`${state.scenario.id}_detections.csv`, csv, "text/csv;charset=utf-8;");
      showToast(`⬇ Exported ${state.records.length} detections to CSV`);
    });
    el.previewGeoJsonBtn.addEventListener("click", () => {
      const gj = window.GeoEngine.buildGeoJson(state.scenario, state.records);
      el.geoJsonPreviewCode.textContent = JSON.stringify(gj, null, 2);
      el.geoJsonModal.classList.remove("hidden");
    });

    // Custom Media Upload
    el.customMediaInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (state.customMediaUrl) URL.revokeObjectURL(state.customMediaUrl);
      state.customMediaUrl = URL.createObjectURL(file);

      if (file.type.startsWith("video/")) {
        state.customMediaType = "video";
        el.uavVideoCanvas.classList.add("hidden");
        el.customVideoElement.classList.remove("hidden");
        el.customOverlayCanvas.classList.remove("hidden");
        el.customVideoElement.src = state.customMediaUrl;
        el.customVideoElement.play().catch(() => {});
        el.resetMediaBtn.classList.remove("hidden");
      } else if (file.type.startsWith("image/")) {
        state.customMediaType = "image";
        const img = new Image();
        img.onload = () => {
          state.customImageObj = img;
          el.uavVideoCanvas.classList.add("hidden");
          el.customVideoElement.classList.add("hidden");
          el.customOverlayCanvas.classList.remove("hidden");
        };
        img.src = state.customMediaUrl;
        el.resetMediaBtn.classList.remove("hidden");
      }
    });

    el.resetMediaBtn.addEventListener("click", () => {
      state.customMediaType = null;
      state.customImageObj = null;
      el.customVideoElement.pause();
      el.customVideoElement.classList.add("hidden");
      el.customOverlayCanvas.classList.add("hidden");
      el.uavVideoCanvas.classList.remove("hidden");
      el.resetMediaBtn.classList.add("hidden");
      el.customMediaInput.value = "";
    });

    // Modals
    el.openArchitectureBtn.addEventListener("click", () => el.architectureModal.classList.remove("hidden"));
    el.openGlossaryBtn.addEventListener("click", () => el.glossaryModal.classList.remove("hidden"));
    document.querySelectorAll(".close-modal").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById(btn.dataset.target)?.classList.add("hidden");
      });
    });
    document.querySelectorAll(".modal").forEach((modal) => {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) modal.classList.add("hidden");
      });
    });
  }

  function populateGlossary() {
    el.glossaryGrid.innerHTML = window.GLOSSARY_TERMS.map(
      (g) => `
        <div class="glossary-item">
          <h4>${g.term}</h4>
          <p>${g.desc}</p>
        </div>
      `
    ).join("");
  }

  // Main Animation Loop (Map + UAV Video + Telemetry Sync)
  let lastTick = performance.now();
  function animationLoop(now) {
    const dt = now - lastTick;
    if (dt >= 85 && state.isPlaying) {
      lastTick = now;
      state.frame = (state.frame + 1) % 241;
      el.videoScrubber.value = state.frame;
    }

    // Update live UAV telemetry in left rail
    const uav = window.GeoEngine.interpolateUavState(state.scenario, state.frame);
    if (uav) {
      el.telemLatLon.textContent = `${uav.lat.toFixed(4)}, ${uav.lon.toFixed(4)}`;
      el.telemAlt.textContent = `${state.calibration.altM.toFixed(1)} m`;
      el.telemOrient.textContent = `${uav.yaw.toFixed(0)}° / ${state.calibration.pitchDeg}° / ${uav.roll.toFixed(1)}°`;
    }

    const sec = Math.floor(state.frame / 10);
    el.videoTimeLabel.textContent = `00:${String(sec).padStart(2, "0")} / 00:24`;
    el.videoMetaLine.textContent = `Frame #${String(state.frame).padStart(3, "0")} · Edge BBox + GNSS Sync`;

    // Slight live jitter on Edge GPU pill
    if (Math.floor(now / 1200) % 2 === 0) {
      el.edgeTelemetryPill.textContent = "ORIN-EDGE · 28.4 FPS · 34ms";
      el.telemPower.textContent = "19.2 W · 3.4 GB";
    } else {
      el.edgeTelemetryPill.textContent = "ORIN-EDGE · 29.1 FPS · 32ms";
      el.telemPower.textContent = "18.8 W · 3.4 GB";
    }

    // Render Map & Video
    window.MapEngine.render(el.gisMapCanvas, state);
    if (state.customMediaType === "video") {
      window.VideoEngine.renderCustomOverlay(el.customOverlayCanvas, state.showBoxes, state.frame, null);
    } else if (state.customMediaType === "image" && state.customImageObj) {
      window.VideoEngine.renderCustomOverlay(el.customOverlayCanvas, state.showBoxes, state.frame, state.customImageObj);
    } else if (!state.customMediaType) {
      window.VideoEngine.renderFrame(el.uavVideoCanvas, state);
    }

    requestAnimationFrame(animationLoop);
  }

  // Bootstrap
  populateGlossary();
  bindEvents();
  loadScenario("flood");
  requestAnimationFrame(animationLoop);
})();
