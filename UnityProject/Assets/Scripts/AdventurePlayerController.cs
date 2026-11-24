using UnityEngine;

namespace Nexoria.Adventure
{
    [RequireComponent(typeof(CharacterController))]
    public sealed class AdventurePlayerController : MonoBehaviour
    {
        [SerializeField] private float walkSpeed = 5f;
        [SerializeField] private float sprintSpeed = 8f;
        [SerializeField] private float gravity = -22f;
        [SerializeField] private Transform cameraTransform;
        private CharacterController controller;
        private float verticalVelocity;

        private void Awake() => controller = GetComponent<CharacterController>();

        private void Update()
        {
            float x = Input.GetAxisRaw("Horizontal");
            float z = Input.GetAxisRaw("Vertical");
            Vector3 input = new Vector3(x, 0f, z);
            if (input.sqrMagnitude > 1f) input.Normalize();
            Vector3 forward = cameraTransform ? Vector3.Scale(cameraTransform.forward, new Vector3(1f, 0f, 1f)).normalized : Vector3.forward;
            Vector3 right = cameraTransform ? cameraTransform.right : Vector3.right;
            Vector3 direction = (forward * input.z + right * input.x).normalized;
            float speed = Input.GetKey(KeyCode.LeftShift) ? sprintSpeed : walkSpeed;
            if (direction.sqrMagnitude > 0.01f) transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(direction), 12f * Time.deltaTime);
            if (controller.isGrounded && verticalVelocity < 0f) verticalVelocity = -2f;
            verticalVelocity += gravity * Time.deltaTime;
            controller.Move((direction * speed + Vector3.up * verticalVelocity) * Time.deltaTime);
        }

        public void SetCamera(Transform value) => cameraTransform = value;
    }
}
