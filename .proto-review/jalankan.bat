@echo off
rem Menjalankan prototipe ATLAS 3SIXTY di http://127.0.0.1:8000/<folder prototipe>/index.html
rem Server statis PHP di root repo supaya lib/ dan uploads/panos/ ikut tersaji.
rem Nama folder diambil dari lokasi file ini, jadi tetap jalan walau folder diganti nama.
for %%I in ("%~dp0.") do set "PROTO=%%~nxI"
cd /d "%~dp0.."
start "" "http://127.0.0.1:8000/%PROTO%/index.html"
php -S 127.0.0.1:8000 -t .
