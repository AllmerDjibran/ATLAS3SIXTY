<?php
$rpIsAdmin = (($userRole === 'admin') && ($userStatus === 'approved'));
?>
<link rel="stylesheet" href="css/reports.css" />
<div id="panelReports" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden"
     data-admin="<?php echo $rpIsAdmin ? '1' : '0'; ?>"
     data-user="<?php echo htmlspecialchars($_SESSION['user'] ?? 'Unknown', ENT_QUOTES); ?>">

    <div id="rpToolbar" class="rp-toolbar">
        <span class="rp-title">📊 Reports</span>
        <div id="rpTabs" class="rp-tabs">
            <button type="button" class="rpTab rpTabActive" data-tab="Snippets">📌 Snippets</button>
            <button type="button" class="rpTab" data-tab="Templates">📋 Templates</button>
            <button type="button" class="rpTab" data-tab="Groups">🗂 Groups</button>
            <button type="button" class="rpTab" data-tab="Docs">📄 Documents</button>
            <button type="button" class="rpTab" data-tab="History">📋 History</button>
        </div>
        <div class="rp-search-wrap" id="rpSearchWrap">
            <input type="text" id="rpSearch" placeholder="🔍 Cari di tab ini…" autocomplete="off" />
        </div>
        <div class="rp-toolbar-actions">
            <button type="button" class="rpToolbarBtn hidden" id="rpBtnPreview">👁 Preview &amp; Send</button>
            <button type="button" class="rpToolbarBtn hidden" id="rpBtnEmailCfg">⚙ Email Setup</button>
            <button type="button" class="rpToolbarBtn hidden" id="rpBtnAdd">+ Add</button>
            <input type="file" id="rpDocDropInput" accept=".pdf,.csv,.xlsx,.txt,.docx" multiple class="hidden" />
        </div>
    </div>

    <div id="rpBody" class="rp-body">

        <div id="rpTabSnippets" class="rp-tab-panel">
            <div id="rpSnippetsGrid" class="rp-snippets-grid"></div>
            <div id="rpSnippetsEmpty" class="rp-empty hidden">
                No snippets yet. Click “+ Add Snippet” to create customizable info widgets.
                <em>Belum ada snippet — tambahkan lewat tombol + Add Snippet.</em>
            </div>
        </div>

        <div id="rpTabTemplates" class="rp-tab-panel hidden">
            <div id="rpTemplatesGrid" class="rp-groups-grid"></div>
            <div id="rpTemplatesEmpty" class="rp-empty hidden">
                No templates yet. Click “+ Add Template” to create a template — give it a name and choose which snippets to include.
                <em>Belum ada template — buat template lalu pilih snippet yang ingin disertakan.</em>
            </div>
        </div>

        <div id="rpTabGroups" class="rp-tab-panel hidden">
            <div id="rpGroupForm" class="rp-group-form hidden">
                <h3 id="rpGroupFormTitle">Add Group</h3>
                <div class="rp-form-row">
                    <div class="rp-field"><label>Group Name</label><input type="text" id="rpGrpName" placeholder="e.g. Area A" /></div>
                    <div class="rp-field"><label>Description</label><input type="text" id="rpGrpDesc" placeholder="Optional" /></div>
                    <div class="rp-field"><label>Color</label><div id="rpGrpColorPicker" class="rp-color-picker"></div></div>
                </div>
                <div class="rp-field"><label>Email Recipients</label>
                    <textarea id="rpGrpEmails" rows="2" placeholder="comma-separated emails, e.g. a@b.com, c@d.com"></textarea>
                </div>
                <div class="rp-field"><label>Assign Scenes</label><div id="rpGrpSceneList" class="rp-scene-checklist"></div></div>
                <div class="rp-form-actions">
                    <button type="button" class="rp-btn-primary" id="rpBtnSaveGroup">Save Group</button>
                    <button type="button" class="rp-btn-secondary" id="rpBtnCancelGroup">Cancel</button>
                </div>
            </div>
            <div id="rpGroupsGrid" class="rp-groups-grid"></div>
            <div id="rpGroupsEmpty" class="rp-empty hidden">
                No groups yet. Groups let you organize scenes by area with live summary stats.
                <em>Belum ada group — kelompokkan scene per area beserta statistik live.</em>
            </div>
        </div>

        <div id="rpTabDocs" class="rp-tab-panel hidden">
            <div id="rpDocDropZone" class="rp-doc-drop-zone hidden">
                <input type="file" id="rpDocDropZoneInput" accept=".pdf,.csv,.xlsx,.txt,.docx" multiple />
                <div class="rp-doc-drop-icon">📄</div>
                <div class="rp-doc-drop-text">Drop files here or click to upload</div>
                <div class="rp-doc-drop-hint">PDF, CSV, XLSX, TXT, DOCX &middot; Max 20 MB each</div>
            </div>
            <div id="rpDocList"></div>
            <div id="rpDocEmpty" class="rp-empty hidden">
                No documents yet. Upload PDFs or reports using the Upload button above.
                <em>Belum ada dokumen — hasil report yang disimpan ke Library akan tampil di sini.</em>
            </div>
        </div>

        <div id="rpTabHistory" class="rp-tab-panel hidden">
            <div id="rpHistoryList"></div>
            <div id="rpHistoryEmpty" class="rp-empty hidden">
                No report activity yet.
                <em>Belum ada aktivitas report — setiap save/email akan tercatat di sini.</em>
            </div>
        </div>

    </div>

    <div id="rpPreviewArea" class="rp-preview-area hidden">
        <iframe id="rpPreviewIframe" class="rp-preview-iframe" title="Report preview" sandbox></iframe>
    </div>

    <div id="rpModalMount"></div>
</div>
