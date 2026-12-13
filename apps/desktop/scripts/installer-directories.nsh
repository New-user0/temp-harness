!include "LogicLib.nsh"

Var orbitFinalDirectory
Var orbitNewDirectory
Var orbitOldDirectory
Var orbitOldMoved
Var orbitNewMoved
Var orbitDirectoryError
Var orbitDirectorySource
Var orbitDirectoryDestination
Var orbitRestoreError
Var orbitDirectoryLogDirectory
Var orbitRecoveryStopped

; MoveFileEx preserves the destination and exposes the Windows error before rollback changes it.
; Open files inside a directory can make its rename return access denied (5).
!macro orbitDirectoryOperation SOURCE DESTINATION RESULT PHASE
  Push $0
  Push $1
  Push $2
  StrCpy $0 0
  ${Do}
    ${If} "${DESTINATION}" == ""
      System::Call 'kernel32::RemoveDirectoryW(w "${SOURCE}") i.r1 ?e'
    ${Else}
      System::Call 'kernel32::MoveFileExW(w "${SOURCE}", w "${DESTINATION}", i 0) i.r1 ?e'
    ${EndIf}
    Pop ${RESULT}
    ${If} "${DESTINATION}" == ""
      ${If} ${RESULT} == 2
      ${OrIf} ${RESULT} == 3
        StrCpy $1 1
      ${EndIf}
    ${EndIf}
    ${If} $1 != 0
      StrCpy ${RESULT} 0
      ${ExitDo}
    ${EndIf}
    ClearErrors
    FileOpen $2 "$PLUGINSDIR\directory-operations.log" a
    ${IfNot} ${Errors}
      FileSeek $2 0 END
      FileWrite $2 "${PHASE}: Windows error: ${RESULT}$\r$\n"
      FileClose $2
    ${EndIf}
    ${If} ${RESULT} != 5
    ${AndIf} ${RESULT} != 32
    ${AndIf} ${RESULT} != 33
      ${ExitDo}
    ${EndIf}
    IntOp $0 $0 + 1
    ${If} $0 >= 10
      ${ExitDo}
    ${EndIf}
    IntOp $1 $0 * 250
    Sleep $1
  ${Loop}
  Pop $2
  Pop $1
  Pop $0
!macroend

!macro orbitReportDirectoryFailure
  ${If} $orbitRestoreError != 0
    StrCpy $orbitRecoveryStopped "1"
  ${EndIf}
  !ifmacrodef customInstallerDirectoryFailed
    !insertmacro customInstallerDirectoryFailed
  !else
    DetailPrint "Directory operation failed ($orbitDirectoryError): $orbitDirectorySource -> $orbitDirectoryDestination; restore error: $orbitRestoreError"
  !endif
!macroend

!macro orbitExtractPayload FILE
  !ifmacrodef customInstallerExtract
    !insertmacro customInstallerExtract "${FILE}"
  !else
    nsExec::ExecToStack '"$PLUGINSDIR\orbit-7za.exe" x -y -bd -bb0 "-o$INSTDIR" "${FILE}"'
    Pop $R0
    Pop $R1
  !endif
  ${If} $R0 != 0
    DetailPrint $R1
    Call orbitRollbackDirectories
    !ifmacrodef customInstallerExtractFailed
      !insertmacro customInstallerExtractFailed "${FILE}"
    !else
      MessageBox MB_OK|MB_ICONEXCLAMATION "$(decompressionFailed)" /SD IDOK
    !endif
    SetErrorLevel 2
    Quit
  ${EndIf}
!macroend

!macro orbitStageApplication
  !ifdef ORBIT_HARNESS_INSTALLER_LOG_DIR
    ; electron-builder defines the cache name after including our function bodies, before this section expands.
    StrCpy $orbitDirectoryLogDirectory "${ORBIT_HARNESS_INSTALLER_LOG_DIR}"
  !endif
  StrCpy $orbitFinalDirectory $INSTDIR
  System::Call 'ole32::CoCreateGuid(g .r0) i .r1'
  ${If} $1 != 0
    SetErrorLevel 2
    Quit
  ${EndIf}
  StrCpy $orbitNewDirectory "$INSTDIR.new-$0"
  StrCpy $orbitOldDirectory "$INSTDIR.old-$0"
  StrCpy $orbitOldMoved ""
  StrCpy $orbitNewMoved ""
  StrCpy $orbitDirectoryError 0
  StrCpy $orbitRestoreError 0
  StrCpy $orbitRecoveryStopped ""
  ClearErrors
  CreateDirectory $orbitNewDirectory
  ${If} ${Errors}
    SetErrorLevel 2
    Quit
  ${EndIf}
  File /oname=$PLUGINSDIR\orbit-7za.exe "${ORBIT_HARNESS_SEVENZIP_PATH}"
  StrCpy $INSTDIR $orbitNewDirectory
  SetOutPath $INSTDIR
  !insertmacro installApplicationFiles
  !ifdef ORBIT_HARNESS_SEVENZIP_LICENSE_DIR
    File /oname=7zip-installer-LICENSE.txt "${ORBIT_HARNESS_SEVENZIP_LICENSE_DIR}\LICENSE.txt"
    File /oname=7zip-installer-COPYING.txt "${ORBIT_HARNESS_SEVENZIP_LICENSE_DIR}\COPYING"
  !endif
  !ifdef UNINSTALLER_ICON
    File /oname=uninstallerIcon.ico "${UNINSTALLER_ICON}"
  !endif
  StrCpy $INSTDIR $orbitFinalDirectory
  SetOutPath $PLUGINSDIR
!macroend

Function .onGUIEnd
  Call orbitCleanupDirectories
FunctionEnd

Function orbitCleanupDirectories
  ${If} $orbitRecoveryStopped == "1"
    Return
  ${EndIf}
  ${If} $orbitFinalDirectory != ""
    Call orbitRollbackDirectories
  ${EndIf}
FunctionEnd

; Only directories created or renamed by this installer are removed during rollback.
Function orbitRollbackDirectories
  SetOutPath $PLUGINSDIR
  ${If} $orbitNewMoved == "1"
    RMDir /r "\\?\$orbitFinalDirectory"
    StrCpy $orbitNewMoved ""
  ${EndIf}
  ${If} $orbitOldMoved == "1"
    !insertmacro orbitDirectoryOperation "$orbitOldDirectory" "$orbitFinalDirectory" $orbitRestoreError "restore"
    ${If} $orbitRestoreError != 0
      ; Leave the complete backup in place if another process prevents restoration.
      DetailPrint $orbitOldDirectory
      RMDir /r "\\?\$orbitNewDirectory"
      Return
    ${EndIf}
    StrCpy $orbitOldMoved ""
  ${EndIf}
  ${If} $orbitNewDirectory != ""
    RMDir /r "\\?\$orbitNewDirectory"
  ${EndIf}
  StrCpy $INSTDIR $orbitFinalDirectory
FunctionEnd

Function orbitPromoteDirectories
  !ifmacrodef InstallerPublishStage
    !insertmacro InstallerPublishStage 2
  !endif
  ; SetOutPath opens a directory handle; release it before either rename.
  SetOutPath $PLUGINSDIR
  ClearErrors
  ${If} ${FileExists} "$orbitFinalDirectory\*.*"
    StrCpy $orbitDirectorySource $orbitFinalDirectory
    StrCpy $orbitDirectoryDestination $orbitOldDirectory
    !insertmacro orbitDirectoryOperation "$orbitDirectorySource" "$orbitDirectoryDestination" $orbitDirectoryError "backup"
    ${If} $orbitDirectoryError != 0
      Call orbitRollbackDirectories
      !insertmacro orbitReportDirectoryFailure
      SetErrors
      Return
    ${EndIf}
    StrCpy $orbitOldMoved "1"
  ${Else}
    ; NSIS can create the destination before the install section starts.
    StrCpy $orbitDirectorySource $orbitFinalDirectory
    StrCpy $orbitDirectoryDestination ""
    !insertmacro orbitDirectoryOperation "$orbitDirectorySource" "" $orbitDirectoryError "remove-empty"
    ${If} $orbitDirectoryError != 0
      Call orbitRollbackDirectories
      !insertmacro orbitReportDirectoryFailure
      SetErrors
      Return
    ${EndIf}
  ${EndIf}
  ClearErrors
  StrCpy $orbitDirectorySource $orbitNewDirectory
  StrCpy $orbitDirectoryDestination $orbitFinalDirectory
  !insertmacro orbitDirectoryOperation "$orbitDirectorySource" "$orbitDirectoryDestination" $orbitDirectoryError "promote"
  ${If} $orbitDirectoryError != 0
    Call orbitRollbackDirectories
    !insertmacro orbitReportDirectoryFailure
    SetErrors
    Return
  ${EndIf}
  StrCpy $orbitNewMoved "1"
  SetOutPath $orbitFinalDirectory
  !ifmacrodef InstallerPublishStage
    !insertmacro InstallerPublishStage 3
  !endif
  ClearErrors
FunctionEnd

!macro orbitFinishDirectories
  StrCpy $orbitNewMoved ""
  ${If} $orbitOldMoved == "1"
    RMDir /r "\\?\$orbitOldDirectory"
    StrCpy $orbitOldMoved ""
  ${EndIf}
!macroend
