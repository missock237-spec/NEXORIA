using UnityEngine;
using Nexoria.Systems;
using Nexoria.World;

namespace Nexoria.Adventure
{
    public sealed class AdventureBootstrap : MonoBehaviour
    {
        [SerializeField] private Material terrainMaterial;

        private void Start()
        {
            RenderSettings.fog = true;
            RenderSettings.fogColor = new Color(0.38f, 0.48f, 0.58f);
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogStartDistance = 180f;
            RenderSettings.fogEndDistance = 900f;

            var world = new GameObject("Nexoria World");
            world.AddComponent<WorldDatabase>();
            var streamer = world.AddComponent<WorldStreamer>();
            streamer.TerrainMaterial = terrainMaterial ?? CreateTerrainMaterial();

            var sunObject = new GameObject("Sun");
            var sun = sunObject.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.intensity = 1.1f;
            sunObject.transform.rotation = Quaternion.Euler(45f, -35f, 0f);
            var sky = world.AddComponent<DayNightCycle>();
            sky.Sun = sun;

            var player = GameObject.CreatePrimitive(PrimitiveType.Capsule);
            player.name = "Peregrin";
            player.transform.position = new Vector3(0f, 40f, 0f);
            player.GetComponent<Collider>().enabled = false;
            var cc = player.AddComponent<CharacterController>();
            cc.height = 1.8f;
            cc.radius = 0.35f;
            var controller = player.AddComponent<AdventurePlayerController>();

            var cameraObject = new GameObject("Adventure Camera");
            var camera = cameraObject.AddComponent<Camera>();
            camera.tag = "MainCamera";
            var follow = cameraObject.AddComponent<AdventureCamera>();
            follow.target = player.transform;
            cameraObject.transform.position = player.transform.position + follow.offset;
            controller.SetCamera(cameraObject.transform);
            streamer.Player = player.transform;
        }

        private static Material CreateTerrainMaterial()
        {
            var shader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            var material = new Material(shader) { name = "Nexoria Terrain" };
            material.color = new Color(0.24f, 0.38f, 0.22f);
            return material;
        }
    }
}
