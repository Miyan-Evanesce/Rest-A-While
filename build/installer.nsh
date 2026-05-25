; Custom NSIS script: 完全控制快捷方式图标（增加错误处理）
!macro customInstall
  ; 创建开始菜单目录（忽略已存在的错误）
  CreateDirectory "$SMPROGRAMS\休息一刻"

  ; 安全地创建开始菜单快捷方式（先检查文件是否存在）
  ${If} ${FileExists} "$INSTDIR\relax-app.exe"
    CreateShortCut "$SMPROGRAMS\休息一刻\休息一刻.lnk" "$INSTDIR\relax-app.exe" "" "$INSTDIR\relax-app.exe" 0
    DetailPrint "Created Start Menu shortcut with exe icon"
  ${Else}
    DetailPrint "WARNING: exe not found, skipping shortcut creation"
  ${EndIf}
!macroend

!macro customUnInstall
  ; 卸载时安全删除快捷方式（忽略不存在的错误）
  Delete "$SMPROGRAMS\休息一刻\休息一刻.lnk"
  RMDir "$SMPROGRAMS\休息一刻"
  DetailPrint "Removed Start Menu shortcut"
!macroend
