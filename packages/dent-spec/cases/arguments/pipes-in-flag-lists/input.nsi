Section
SetFileAttributes "$INSTDIR\app.ini" hidden | readonly
SetFileAttributes "$INSTDIR\app.ini" HIDDEN |READONLY| SYSTEM
SetFileAttributes "$INSTDIR\app.ini" HIDDEN|READONLY
CreateShortcut "$DESKTOP\App.lnk" "$INSTDIR\app.exe" "" "" 0 SW_SHOWNORMAL alt | control | F5 "Start | Run"
CreateShortcut "$DESKTOP\App.lnk" "$INSTDIR\app.exe" "" "" 0 SW_SHOWNORMAL ALT|CONTROL|F5 "Start | Run"
SectionEnd
