; KataBox NSIS installer hooks (ADR 0021), included by Tauri's installer template.

; Before the files are removed: revoke the sandbox's folder grants and delete the
; AppContainer profile through kb-runner's cleanup (`katabox-desktop.exe --uninstall-cleanup`).
; Skipped when an update runs the old uninstaller (`/UPDATE`): the next version keeps
; using the same sandbox. User data is removed only by Tauri's own "Delete the
; application data" checkbox (off by default).
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    ${If} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --uninstall-cleanup'
    ${EndIf}
  ${EndIf}
!macroend

; katabox:// links (ADR 0044): register the URL protocol for this user (installMode is
; currentUser), pointing at this install's executable. Dev builds never run this.
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "Software\Classes\katabox" "" "URL:KataBox"
  WriteRegStr HKCU "Software\Classes\katabox" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\katabox\DefaultIcon" "" '"$INSTDIR\${MAINBINARYNAME}.exe",0'
  WriteRegStr HKCU "Software\Classes\katabox\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
!macroend

; Remove the protocol on a real uninstall; an update (`/UPDATE`) keeps it, and the new
; version writes it again.
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegKey HKCU "Software\Classes\katabox"
  ${EndIf}
!macroend
