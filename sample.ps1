Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice.SetOutputToWaveFile("$PWD\public\sample.wav")
$voice.Speak("Hi Rohit! Mumbai launch ka update kya hai?")
$voice.Rate = -1
$voice.Speak("Hi Priya. Venue confirm ho gaya hai. Friday ko, three P M. Budget fifty thousand rupees hai.")
$voice.Rate = 0
$voice.Speak("Great! Main invitations aaj bhej doongi. Rohit, tum final guest list Thursday tak share kar dena.")
$voice.Rate = -1
$voice.Speak("Haan, done. Catering bhi book ho gayi hai.")
$voice.Dispose()
