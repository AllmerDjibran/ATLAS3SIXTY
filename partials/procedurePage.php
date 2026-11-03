<?php
// Panel Procedure Simulator. $userRole / $userStatus didefinisikan index.php sebelum include.
$psCanManage = ($userRole === 'admin') && ($userStatus === 'approved');
?>
<link rel="stylesheet" href="<?= pv_asset('css/procedures.css') ?>">
<div id="panelProcedures" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden"
     data-admin="<?php echo $psCanManage ? '1' : '0'; ?>"
     data-user="<?php echo htmlspecialchars($_SESSION['user'] ?? '', ENT_QUOTES); ?>">

    <div id="psToolbar">
        <div id="psToolbarLeft">
            <span id="psTitle">🧪 Procedure Simulation</span>
            <div id="psTabs">
                <button type="button" class="ps-tab-btn psTabActive" data-tab="run">▶ Run</button>
                <button type="button" class="ps-tab-btn" data-tab="evaluation">📊 Evaluation</button>
                <button type="button" class="ps-tab-btn hidden" id="psTabManageBtn" data-tab="manage">⚙ Manage Scenarios</button>
            </div>
        </div>
        <div id="psToolbarRight"></div>
    </div>

    <!-- ── RUN tab ── -->
    <div id="psTabRun" class="ps-tab-panel">
        <div class="ps-run-search">
            <input type="text" id="psScenarioSearch" placeholder="🔍 Cari skenario…" autocomplete="off" />
        </div>
        <div id="psScenarioGrid" class="ps-scenario-grid"></div>

        <div id="psSimulator" class="hidden">
            <div id="psPanoWrap">
                <div id="psPanoDiv"></div>
                <div id="psSimViewerMsg" class="ps-sim-msg hidden"></div>

                <div id="psSimHud" class="hidden">
                    <div id="psSimHudTitle"></div>
                    <div id="psSimHudProgress"><div id="psSimHudBar"></div></div>
                    <span id="psSimHudText">0 / 0</span>
                    <div id="psSimHudTimer" class="ps-hud-timer hidden"></div>
                    <div class="ps-hud-btns">
                        <button type="button" id="btnPsAbandonHud" class="btnDanger">✕ Leave Simulation</button>
                        <button type="button" id="btnPsFinishHud" class="btnPrimary hidden">✓ Finish</button>
                    </div>
                </div>

                <div id="psTimeLimitWarning" class="ps-time-warning hidden"></div>

                <div id="psWaitDelayOverlay" class="ps-wait-overlay hidden">
                    <div class="ps-wait-box">
                        <div class="ps-wait-icon">⏳</div>
                        <h3 id="psWaitDelayTitle">Please Wait</h3>
                        <p id="psWaitDelayMsg"></p>
                        <div class="ps-wait-countdown" id="psWaitCountdown">0s</div>
                        <div class="ps-wait-bar-wrap"><div id="psWaitBar" class="ps-wait-bar"></div></div>
                        <div class="ps-wait-hint">You can explore the panorama.<br>Next step unlocks when timer ends.</div>
                    </div>
                </div>
            </div>

            <div id="psChecklist">
                <div id="psChecklistHeader">
                    <h3 id="psChecklistTitle">Procedure</h3>
                    <div id="psProgressWrap">
                        <div id="psProgressTrack"><div id="psProgressBar"></div></div>
                        <span id="psProgressText">0 / 0 required</span>
                    </div>
                    <div id="psChecklistTimer" class="ps-checklist-timer hidden"></div>
                </div>
                <div id="psStepsList"></div>
                <div id="psChecklistFooter">
                    <button type="button" id="btnPsAbandon" class="btnDanger">✕ Leave Simulation</button>
                    <button type="button" id="btnPsFinish" class="btnPrimary hidden">✓ Finish</button>
                </div>
            </div>
        </div>

        <div id="psStepWarnModal" class="ps-step-warn-modal hidden">
            <div class="ps-step-warn-box">
                <div class="ps-step-warn-icon">⚠️</div>
                <h3>Confirm Action</h3>
                <div class="ps-step-warn-note">This action may affect your assessment score. Continue if you are sure.</div>
                <div class="ps-step-warn-btns">
                    <button type="button" id="btnPsStepWarnBack" class="btnSecondary">Cancel</button>
                    <button type="button" id="btnPsStepWarnProceed" class="btnDanger">Continue</button>
                </div>
            </div>
        </div>
    </div>

    <!-- ── EVALUATION tab ── -->
    <div id="psTabEvaluation" class="ps-tab-panel hidden">
        <div class="ps-eval-toolbar">
            <span class="ps-toolbar-heading">Simulation Results</span>
            <select id="psEvalScenarioFilter" class="ps-filter-select">
                <option value="">All Scenarios</option>
            </select>
            <select id="psEvalUserFilter" class="ps-filter-select">
                <option value="">All Users</option>
            </select>
        </div>
        <div id="psEvalBody"></div>
    </div>

    <!-- ── MANAGE tab (admin only) ── -->
    <div id="psTabManage" class="ps-tab-panel hidden">
        <div id="psManageList">
            <div class="ps-manage-header">
                <span class="ps-toolbar-heading">Scenarios</span>
                <button type="button" class="btnPrimary" id="btnPsNewScenario">+ New Scenario</button>
            </div>
            <div id="psManageCards"></div>
        </div>

        <div id="psScenarioEditor" class="hidden">
            <div class="ps-ed-header">
                <h2 id="psEditorHeading">New Scenario</h2>
                <div class="ps-ed-header-btns">
                    <button type="button" class="btnPrimary" id="btnPsEdSave">💾 Save Scenario</button>
                    <button type="button" class="btnSecondary" id="btnPsEdBack">← Back</button>
                </div>
            </div>

            <div class="ps-ed-section">
                <h3>Scenario Details</h3>
                <div class="ps-form-row">
                    <div class="field">
                        <label>Title <span class="ps-req">*</span></label>
                        <input type="text" id="psEdTitle" placeholder="e.g. Compressor Startup Procedure" />
                    </div>
                </div>
                <div class="field">
                    <label>Description</label>
                    <input type="text" id="psEdDesc" placeholder="Optional description for the operator" />
                </div>
                <div class="ps-form-row">
                    <div class="field">
                        <label>Passing Score (%)</label>
                        <input type="number" id="psEdPassScore" value="80" min="0" max="100" />
                    </div>
                    <div class="field">
                        <label>Wrong-action Penalty (%)</label>
                        <input type="number" id="psEdPenalty" value="5" min="0" max="50" />
                        <div class="hint">Subtracted from total score per wrong task action.</div>
                    </div>
                    <div class="field">
                        <label>Out-of-Sequence Penalty (%)</label>
                        <input type="number" id="psEdSeqPenalty" value="20" min="0" max="100" />
                        <div class="hint">Subtracted per sequential step completed out of order.</div>
                    </div>
                </div>
                <div class="ps-form-row">
                    <div class="field">
                        <label>⏱ Time Limit (minutes)</label>
                        <input type="number" id="psEdTimeLimit" value="" min="1" placeholder="e.g. 15 (leave blank = no limit)" />
                        <div class="hint">Simulation auto-submits when exceeded. Leave blank for no limit.</div>
                    </div>
                    <div class="field">
                        <label>⚠ Checkpoint Warning (minutes)</label>
                        <input type="number" id="psEdCheckpoint" value="" min="1" placeholder="e.g. 12 (leave blank = none)" />
                        <div class="hint">Shows a warning banner when this time is reached.</div>
                    </div>
                    <div class="field">
                        <label>🔴 Time Exceeded Penalty (%)</label>
                        <input type="number" id="psEdTimePenalty" value="20" min="0" max="100" />
                        <div class="hint">Deducted from score if simulation is auto-submitted by the timer.</div>
                    </div>
                </div>
            </div>

            <div class="ps-ed-section">
                <h3>Enrolled Users</h3>
                <div class="hint hint-tight">Only enrolled users can run this scenario.</div>
                <div id="psEnrollList" class="ps-enroll-grid"></div>
            </div>

            <div class="ps-ed-section">
                <div class="ps-ed-section-head">
                    <h3>Procedure Steps</h3>
                    <button type="button" class="btnPrimary" id="btnPsAddStep">+ Add Step</button>
                </div>
                <div id="psEdStepsList"></div>
            </div>
        </div>
    </div>

    <!-- ── Overlays ── -->
    <div id="psTaskPopup" class="hidden">
        <div id="psTaskPopupInner">
            <button type="button" id="psTaskPopupClose" class="ps-popup-close">✕</button>
            <h3 id="psTaskTitle"></h3>
            <p id="psTaskInstructions" class="ps-task-instr"></p>
            <div id="psTaskActions" class="ps-task-actions"></div>
            <div id="psTaskFeedback" class="ps-task-feedback hidden"></div>
        </div>
    </div>

    <div id="psResultOverlay" class="hidden">
        <div id="psResultBox">
            <h2 id="psResultTitle"></h2>
            <div id="psResultScore" class="ps-result-score"></div>
            <p id="psResultSummary" class="ps-result-summary"></p>
            <div id="psResultDetails" class="ps-result-details"></div>
            <button type="button" class="btnPrimary" id="btnPsResultClose">Close &amp; Return</button>
        </div>
    </div>

    <div id="psDetailModal" class="hidden">
        <div id="psDetailBox">
            <div class="ps-modal-header">
                <h3 id="psDetailTitle"></h3>
                <div class="ps-modal-header-actions">
                    <button type="button" id="btnPsDetailPdf" class="btnSecondary">⬇ Download PDF</button>
                    <button type="button" id="psDetailModalClose" class="ps-popup-close">✕</button>
                </div>
            </div>
            <div id="psDetailBody"></div>
        </div>
    </div>

    <div id="psStepEdModal" class="hidden">
        <div id="psStepEdBox">
            <div class="ps-modal-header">
                <h3 id="psStepEdModalTitle">Add Step</h3>
                <button type="button" id="btnPsStepEdCancel" class="ps-popup-close">✕</button>
            </div>
            <div class="ps-step-ed-body">
                <div class="ps-form-row">
                    <div class="field ps-flex2">
                        <label>Step Title <span class="ps-req">*</span></label>
                        <input type="text" id="psStepEdTitle" placeholder="e.g. Open Main Isolation Valve" />
                    </div>
                    <div class="field ps-check-field">
                        <label><input type="checkbox" id="psStepEdRequired" checked /> Required step</label>
                    </div>
                </div>
                <div class="ps-form-row">
                    <div class="field">
                        <label>Execution Order</label>
                        <select id="psStepEdExecution">
                            <option value="sequential">🔒 Sequential — must complete previous step first</option>
                            <option value="parallel">⚡ Parallel — can be done simultaneously with other steps</option>
                        </select>
                    </div>
                </div>
                <div class="field">
                    <label>Instructions (shown to operator)</label>
                    <textarea id="psStepEdInstr" rows="2" placeholder="e.g. Turn the red valve handle counter-clockwise 3 full turns until fully open."></textarea>
                </div>
                <div class="ps-form-row">
                    <div class="field">
                        <label>⏳ Wait Delay After Step (seconds)</label>
                        <input type="number" id="psStepEdWaitDelay" min="0" placeholder="e.g. 120 (leave blank = no wait)" />
                        <div class="hint">After completing this step, a countdown popup blocks the next step. Leave blank to skip.</div>
                    </div>
                    <div class="field ps-flex2">
                        <label>Wait Notification Message</label>
                        <input type="text" id="psStepEdWaitMsg" placeholder="e.g. Waiting for gas pressure to release from pipe…" />
                    </div>
                </div>
                <div class="field">
                    <label>Panorama Scene <span class="ps-req">*</span></label>
                    <select id="psStepEdScene"><option value="">— Select panorama scene —</option></select>
                </div>
                <div class="ps-ed-hotspot-row">
                    <div class="field">
                        <label>Hotspot Pitch (°)</label>
                        <input type="number" id="psStepEdHsPitch" step="0.1" placeholder="e.g. -12.5" />
                    </div>
                    <div class="field">
                        <label>Hotspot Yaw (°)</label>
                        <input type="number" id="psStepEdHsYaw" step="0.1" placeholder="e.g. 45.0" />
                    </div>
                    <button type="button" class="btnSecondary" id="btnPsPickHotspot">📍 Pick from Panorama</button>
                </div>
                <div class="ps-task-ed-head">
                    <div class="ps-task-ed-head-top">
                        <label>Task Buttons</label>
                        <button type="button" class="btnSecondary" id="btnPsAddTask">+ Add Task</button>
                    </div>
                    <div class="hint">Task buttons appear in the hotspot popup. Mark exactly the correct action(s). Wrong actions deduct points.</div>
                    <div id="psTaskEdList"></div>
                </div>
            </div>
            <div class="ps-modal-footer">
                <button type="button" class="btnSecondary" id="btnPsStepEdCancel2">Cancel</button>
                <button type="button" class="btnPrimary" id="btnPsStepEdSave">✓ Save Step</button>
            </div>
        </div>
    </div>

    <div id="psPickModal" class="hidden">
        <div id="psPickBox">
            <div class="ps-modal-header">
                <h3>📍 Pick Hotspot Position</h3>
                <button type="button" id="psPickModalClose" class="ps-popup-close">✕</button>
            </div>
            <p class="ps-pick-instr">
                Navigate the panorama to look at the target position,<br>
                then click <strong>Set Position at View Center</strong>.
            </p>
            <div id="psPickPanoWrap">
                <div id="psPickPanoDiv"></div>
                <div class="ps-pick-crosshair">⊕</div>
            </div>
            <div class="ps-modal-footer">
                <button type="button" class="btnSecondary" id="psPickModalClose2">Cancel</button>
                <button type="button" class="btnPrimary" id="btnPsPickCapture">📍 Set Position at View Center</button>
            </div>
        </div>
    </div>

</div>
