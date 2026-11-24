#if UNITY_EDITOR
using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace Nexoria.Editor
{
    public sealed class WorldDataBuildHook : IPreprocessBuildWithReport
    {
        public int callbackOrder => 0;

        public void OnPreprocessBuild(BuildReport report)
        {
            string projectRoot = Path.GetFullPath(Path.Combine(Application.dataPath, "../.."));
            string source = Path.Combine(projectRoot, "WorldData");
            string destination = Path.Combine(Application.streamingAssetsPath, "WorldData");
            if (!Directory.Exists(source))
                throw new BuildFailedException($"WorldData introuvable : {source}");
            if (Directory.Exists(destination)) Directory.Delete(destination, true);
            FileUtil.CopyFileOrDirectory(source, destination);
            AssetDatabase.Refresh();
        }
    }
}
#endif
