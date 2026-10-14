<?php
$dashCanViewUsers = (($userRole === 'admin') && ($userStatus === 'approved'));
?>
<div id="panelDashboard" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden"
     data-admin="<?php echo $dashCanViewUsers ? '1' : '0'; ?>">

    <div class="dash-head">
        <div class="dash-head-left">
            <h4 class="dash-title">📊 Dashboard</h4>
            <span class="dash-subtitle">Statistik live &amp; ringkasan penggunaan</span>
        </div>
        <div class="dash-head-actions">
            <span id="dashUpdatedAt" class="dash-updated"></span>
            <button type="button" id="btnDashRefresh" class="btn-sm" title="Muat ulang statistik">⟳ Refresh</button>
        </div>
    </div>

    <div id="dashKpiRow" class="dash-kpi-row"></div>

    <div class="dash-row">
        <div class="dash-card">
            <div class="dash-card-title">👁️ Observations per Status</div>
            <div class="dash-card-body" id="dashCardObsByStatus"></div>
        </div>
        <div class="dash-card">
            <div class="dash-card-title">📌 Info Tags per Scene (Top 8)</div>
            <div class="dash-card-body" id="dashCardTagsPerScene"></div>
        </div>
        <div class="dash-card dash-card-users hidden" id="dashCardUsersWrap">
            <div class="dash-card-title">👥 Users</div>
            <div class="dash-card-body" id="dashCardUsersByRole"></div>
        </div>
    </div>

    <div class="dash-row">
        <div class="dash-card dash-card-lg hidden" id="dashCardSimWrap">
            <div class="dash-card-title">🧪 Simulation Performance</div>
            <div class="dash-card-body" id="dashCardSimPerf"></div>
        </div>
        <div class="dash-card">
            <div class="dash-card-title">📄 Saved Documents</div>
            <div class="dash-card-body" id="dashCardDocs"></div>
        </div>
    </div>

    <div class="dash-row">
        <div class="dash-card dash-card-full">
            <div class="dash-card-title">🕘 Aktivitas Terbaru</div>
            <div class="dash-card-body" id="dashCardActivity"></div>
        </div>
    </div>

    <div id="dashError" class="dash-error hidden"></div>
</div>
