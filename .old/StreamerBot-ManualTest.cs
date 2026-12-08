// Streamer.bot: create an Action with Execute C# Code, paste this whole file, and run it manually.
// Enable “События из своих Actions” in Afterimage and use the updated OBS URL.
// Optional Action arguments: viewerName, viewerLogin, watchTime, clipCount. They are your own
// arguments, not Twitch statistics supplied automatically. No dependencies or network calls.
using System;
using System.Globalization;
using System.Text;
public class CPHInline
{
    static string JsonString(string value)
    {
        if (value == null) value = "";
        StringBuilder text = new StringBuilder("\"");
        foreach (char ch in value)
        {
            if (ch == '"' || ch == '\\') text.Append('\\').Append(ch);
            else if (ch < 32) text.Append("\\u").Append(((int)ch).ToString("x4", CultureInfo.InvariantCulture));
            else text.Append(ch);
        }
        return text.Append('"').ToString();
    }

    public bool Execute()
    {
        string viewerName, viewerLogin, watchTime;
        int clips;
        if (!CPH.TryGetArg("viewerName", out viewerName) || String.IsNullOrWhiteSpace(viewerName)) viewerName = "Northstar";
        if (!CPH.TryGetArg("viewerLogin", out viewerLogin) || String.IsNullOrWhiteSpace(viewerLogin)) viewerLogin = "northstar";
        if (!CPH.TryGetArg("watchTime", out watchTime) || String.IsNullOrWhiteSpace(watchTime)) watchTime = "12 ч 40 мин";
        if (!CPH.TryGetArg("clipCount", out clips)) clips = 7;

        string payload =
            "{\"type\":\"custom\",\"name\":" + JsonString(viewerName) +
            ",\"login\":" + JsonString(viewerLogin) +
            ",\"id\":" + JsonString(Guid.NewGuid().ToString("N")) +
            ",\"detail\":\"Цель эфира достигнута\"," +
            "\"stats\":[{\"label\":\"Режим\",\"value\":\"Тест из Streamer.bot\"}]," +
            "\"fields\":{\"watch_time\":{\"label\":\"Время просмотра\",\"value\":" + JsonString(watchTime) +
            "},\"clips\":{\"label\":\"Клипы\",\"value\":" + Math.Max(0, clips).ToString(CultureInfo.InvariantCulture) + "}}}";
        string envelope = "{\"event\":{\"source\":\"General\",\"type\":\"Custom\"},\"data\":{\"data\":" + JsonString(payload) + "}}";
        CPH.WebsocketBroadcastString(envelope);
        return true;
    }
}
