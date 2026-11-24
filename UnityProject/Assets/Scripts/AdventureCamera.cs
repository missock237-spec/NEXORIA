using UnityEngine;

namespace Nexoria.Adventure
{
    public sealed class AdventureCamera : MonoBehaviour
    {
        public Transform target;
        public Vector3 offset = new(0f, 5.5f, -8f);
        public float followSharpness = 10f;
        public float lookHeight = 1.4f;

        private void LateUpdate()
        {
            if (!target) return;
            Vector3 wanted = target.position + target.rotation * offset;
            transform.position = Vector3.Lerp(transform.position, wanted, 1f - Mathf.Exp(-followSharpness * Time.deltaTime));
            transform.LookAt(target.position + Vector3.up * lookHeight);
        }
    }
}
