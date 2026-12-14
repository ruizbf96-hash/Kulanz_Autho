Attribute VB_Name = "ImportDemandeCCR"
' =====================================================================
' Team Garantie GEA - Import d'une demande dans l'outil GBS 1971
'
' A ranger dans le classeur "Import demande CCR.xlsm", place dans le
' MEME dossier que l'outil GBS 1971 (V:\GARANTIE\Demandes CCR).
' L'outil GBS n'est jamais modifie : cette macro l'ouvre et remplit
' seulement les cellules jaunes, a partir du fichier prepare par le site
' (sous-dossier Import).
'
' Les lignes sont retrouvees par leur LIBELLE (ex. "4a.", "Kilom") :
' la macro reste valable quand l'outil GBS est mis a jour.
' =====================================================================
Option Explicit

Private Const SOUS_DOSSIER As String = "Import"
Private Const DOSSIER_TRAITES As String = "Traités"
Private Const MOTIF_OUTIL As String = "*1971*.xls*"
Private Const LIGNES_MAX As Long = 150

Public Sub ImporterDemandeCCR()
    Dim dossier As String, dossierImport As String, fichier As String
    dossier = ThisWorkbook.Path
    dossierImport = dossier & "\" & SOUS_DOSSIER

    fichier = ChoisirFichier(dossierImport)
    If fichier = "" Then Exit Sub

    Dim lignes() As String
    lignes = Split(LireUtf8(dossierImport & "\" & fichier), vbLf)

    Dim onglet As String, ref As String, i As Long
    For i = LBound(lignes) To UBound(lignes)
        Dim l As String: l = Replace(lignes(i), vbCr, "")
        If Left$(l, 7) = "ONGLET;" Then onglet = Mid$(l, 8)
        If Left$(l, 4) = "REF;" Then ref = Mid$(l, 5)
    Next i
    If onglet = "" Then
        MsgBox "Fichier invalide : onglet de marque absent.", vbExclamation
        Exit Sub
    End If

    Dim wb As Workbook
    Set wb = OuvrirOutilGBS(dossier)
    If wb Is Nothing Then Exit Sub

    Dim ws As Worksheet
    On Error Resume Next
    Set ws = wb.Worksheets(onglet)
    On Error GoTo 0
    If ws Is Nothing Then
        MsgBox "Onglet """ & onglet & """ introuvable dans " & wb.Name & ".", vbExclamation
        Exit Sub
    End If
    ws.Activate

    Dim ok As Long, erreurs As String, p() As String
    For i = LBound(lignes) To UBound(lignes)
        l = Replace(lignes(i), vbCr, "")
        If Left$(l, 1) = "#" Or InStr(l, ";") = 0 Then GoTo suivante
        p = Split(l, ";", 4)
        If UBound(p) < 3 Then GoTo suivante
        If Len(p(0)) <> 1 Then GoTo suivante          ' REF, ONGLET, SITE...
        Dim r As Long
        r = TrouverLigne(ws, p(0), p(1))
        If r = 0 Then
            erreurs = erreurs & vbLf & "- libellé """ & Split(p(1), "|")(0) & """ introuvable"
            GoTo suivante
        End If
        On Error Resume Next
        ws.Range(p(2) & r).Value = Valeur(p(3))
        If Err.Number <> 0 Then
            erreurs = erreurs & vbLf & "- " & p(2) & r & " : " & Err.Description
            Err.Clear
        Else
            ok = ok + 1
        End If
        On Error GoTo 0
suivante:
    Next i

    ' Fichier traite : deplace dans Import\Traites
    On Error Resume Next
    If Dir(dossierImport & "\" & DOSSIER_TRAITES, vbDirectory) = "" Then MkDir dossierImport & "\" & DOSSIER_TRAITES
    Kill dossierImport & "\" & DOSSIER_TRAITES & "\" & fichier
    Name dossierImport & "\" & fichier As dossierImport & "\" & DOSSIER_TRAITES & "\" & fichier
    On Error GoTo 0

    Dim msg As String
    msg = ok & " cellule(s) remplie(s) dans " & wb.Name & " (onglet " & onglet & ")" & vbLf & "Demande : " & ref
    If erreurs <> "" Then
        MsgBox msg & vbLf & vbLf & "À vérifier :" & erreurs, vbExclamation, "Import demande CCR"
    Else
        MsgBox msg & vbLf & vbLf & "Vérifiez le résultat, puis faites la capture d'écran pour DISS.", vbInformation, "Import demande CCR"
    End If
End Sub

' Liste les fichiers du dossier Import ; propose le plus recent
Private Function ChoisirFichier(dossierImport As String) As String
    Dim f As String, n As Long, liste As String, noms() As String, recent As String, dRecent As Date
    ReDim noms(0)
    If Dir(dossierImport, vbDirectory) = "" Then
        MsgBox "Aucun dossier " & dossierImport & vbLf & "Préparez d'abord une demande depuis le site (fiche > Préparer pour Excel).", vbExclamation
        Exit Function
    End If
    f = Dir(dossierImport & "\GBS_*.txt")
    Do While f <> ""
        n = n + 1
        ReDim Preserve noms(n)
        noms(n) = f
        If FileDateTime(dossierImport & "\" & f) >= dRecent Then dRecent = FileDateTime(dossierImport & "\" & f): recent = n
        f = Dir()
    Loop
    If n = 0 Then
        MsgBox "Aucune demande à importer dans " & dossierImport & ".", vbInformation
        Exit Function
    End If
    If n = 1 Then ChoisirFichier = noms(1): Exit Function
    Dim i As Long
    For i = 1 To n
        liste = liste & i & " - " & noms(i) & vbLf
    Next i
    Dim rep As String
    rep = InputBox("Demandes à importer :" & vbLf & vbLf & liste & vbLf & "Numéro à importer :", "Import demande CCR", recent)
    If rep = "" Then Exit Function
    If Not IsNumeric(rep) Then Exit Function
    If CLng(rep) < 1 Or CLng(rep) > n Then Exit Function
    ChoisirFichier = noms(CLng(rep))
End Function

' Outil GBS 1971 : deja ouvert, sinon la version la plus recente du dossier
Private Function OuvrirOutilGBS(dossier As String) As Workbook
    Dim wb As Workbook
    For Each wb In Application.Workbooks
        If wb.Name Like MOTIF_OUTIL And wb.Name <> ThisWorkbook.Name Then Set OuvrirOutilGBS = wb: Exit Function
    Next wb
    Dim f As String, meilleur As String, dMax As Date
    f = Dir(dossier & "\" & MOTIF_OUTIL)
    Do While f <> ""
        If f <> ThisWorkbook.Name And Left$(f, 2) <> "~$" Then
            If FileDateTime(dossier & "\" & f) > dMax Then dMax = FileDateTime(dossier & "\" & f): meilleur = f
        End If
        f = Dir()
    Loop
    If meilleur = "" Then
        MsgBox "Outil GBS 1971 introuvable dans " & dossier, vbExclamation
        Exit Function
    End If
    Set OuvrirOutilGBS = Workbooks.Open(dossier & "\" & meilleur)
End Function

' Premiere ligne dont la cellule (colonne colLib) commence par l'un des libelles "a|b|c" (dans cet ordre)
Private Function TrouverLigne(ws As Worksheet, colLib As String, libelles As String) As Long
    Dim alt() As String, k As Long, r As Long, t As String
    alt = Split(libelles, "|")
    For k = LBound(alt) To UBound(alt)
        For r = 1 To LIGNES_MAX
            t = Trim$(ws.Range(colLib & r).Text)
            If Len(t) >= Len(alt(k)) Then
                If LCase$(Left$(t, Len(alt(k)))) = LCase$(alt(k)) Then TrouverLigne = r: Exit Function
            End If
        Next r
    Next k
End Function

' D:jj/mm/aaaa -> date ; N:123 -> nombre ; sinon texte
Private Function Valeur(s As String) As Variant
    If Left$(s, 2) = "D:" Then
        Dim d() As String: d = Split(Mid$(s, 3), "/")
        Valeur = DateSerial(CInt(d(2)), CInt(d(1)), CInt(d(0)))
    ElseIf Left$(s, 2) = "N:" Then
        Valeur = CLng(Mid$(s, 3))
    Else
        Valeur = s
    End If
End Function

Private Function LireUtf8(chemin As String) As String
    Dim st As Object
    Set st = CreateObject("ADODB.Stream")
    st.Type = 2
    st.Charset = "utf-8"
    st.Open
    st.LoadFromFile chemin
    LireUtf8 = st.ReadText
    st.Close
    If Left$(LireUtf8, 1) = ChrW(&HFEFF) Then LireUtf8 = Mid$(LireUtf8, 2)
End Function
