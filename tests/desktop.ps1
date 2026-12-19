param([Parameter(Mandatory)][string]$Executable)
$ErrorActionPreference = 'Stop'
if ($env:TEST_RUNNER -ne 'github-hosted') { throw 'Requires a clean hosted runner' }

# Query the installed app's accessibility tree without a debugging endpoint.
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$checks = [System.Windows.Automation.PropertyCondition]::new(
    [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
    [System.Windows.Automation.ControlType]::CheckBox
)
$app = Start-Process -FilePath $Executable -PassThru
try {
    $timeout = [DateTime]::UtcNow.AddSeconds(60)
    while ([DateTime]::UtcNow -lt $timeout) {
        Start-Sleep -Milliseconds 500
        $app.Refresh()
        if ($app.HasExited) { throw "App exited with code $($app.ExitCode)" }
        if ($app.MainWindowHandle -eq [IntPtr]::Zero) { continue }
        try {
            $window = [System.Windows.Automation.AutomationElement]::FromHandle($app.MainWindowHandle)
            $controls = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $checks)
            foreach ($control in $controls) {
                if ($control.Current.Name -like 'Shooting Cans *') {
                    Write-Output 'Restored the level 37 PvE raid checkbox in the installed app.'
                    return
                }
            }
        } catch [System.Windows.Automation.ElementNotAvailableException] {
            continue
        }
    }
    if ($window) {
        $elements = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
        $elements | Select-Object -First 35 | ForEach-Object { Write-Output $_.Current.Name }
    }
    throw 'Could not find the saved raid task in the installed app.'
} finally {
    if (!$app.HasExited) { Stop-Process -Id $app.Id }
}
