#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <vulkan/vulkan.h>

#define CHECK(call) do { \
    VkResult status = (call); \
    if (status != VK_SUCCESS) { \
        fprintf(stderr, "%s failed (%d)\n", #call, status); \
        exit(EXIT_FAILURE); \
    } \
} while (0)

static VkPhysicalDevice venus(VkInstance instance) {
    uint32_t count;
    CHECK(vkEnumeratePhysicalDevices(instance, &count, NULL));
    VkPhysicalDevice devices[count];
    CHECK(vkEnumeratePhysicalDevices(instance, &count, devices));
    VkPhysicalDevice cpu = VK_NULL_HANDLE;
    for (uint32_t i = 0; i < count; ++i) {
        VkPhysicalDeviceDriverProperties driver = {
            .sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_DRIVER_PROPERTIES,
        };
        VkPhysicalDeviceProperties2 info = {
            .sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_PROPERTIES_2,
            .pNext = &driver,
        };
        vkGetPhysicalDeviceProperties2(devices[i], &info);
        if (driver.driverID != VK_DRIVER_ID_MESA_VENUS)
            continue;
        if (info.properties.deviceType != VK_PHYSICAL_DEVICE_TYPE_CPU)
            return devices[i];
        cpu = devices[i];
    }
    if (cpu)
        return cpu;
    fprintf(stderr, "No Venus device\n");
    exit(EXIT_FAILURE);
}

static uint32_t graphics_queue(VkPhysicalDevice gpu) {
    uint32_t count;
    vkGetPhysicalDeviceQueueFamilyProperties(gpu, &count, NULL);
    VkQueueFamilyProperties families[count];
    vkGetPhysicalDeviceQueueFamilyProperties(gpu, &count, families);
    for (uint32_t i = 0; i < count; ++i)
        if (families[i].queueFlags & VK_QUEUE_GRAPHICS_BIT)
            return i;
    fprintf(stderr, "No graphics queue\n");
    exit(EXIT_FAILURE);
}

struct buffer {
    VkBuffer handle;
    VkDeviceMemory memory;
};

static struct buffer buffer(VkPhysicalDevice gpu, VkDevice device, VkDeviceSize size, int fd) {
    const VkExternalMemoryHandleTypeFlagBits dma = VK_EXTERNAL_MEMORY_HANDLE_TYPE_DMA_BUF_BIT_EXT;
    VkExternalMemoryBufferCreateInfo external = {
        .sType = VK_STRUCTURE_TYPE_EXTERNAL_MEMORY_BUFFER_CREATE_INFO,
        .handleTypes = dma,
    };
    VkBufferCreateInfo create = {
        .sType = VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO,
        .pNext = fd >= 0 ? &external : NULL,
        .size = size,
        .usage = fd >= 0 ? VK_BUFFER_USAGE_TRANSFER_SRC_BIT : VK_BUFFER_USAGE_TRANSFER_DST_BIT,
    };
    struct buffer result;
    CHECK(vkCreateBuffer(device, &create, NULL, &result.handle));
    VkMemoryRequirements req;
    vkGetBufferMemoryRequirements(device, result.handle, &req);
    VkImportMemoryFdInfoKHR imported = {
        .sType = VK_STRUCTURE_TYPE_IMPORT_MEMORY_FD_INFO_KHR,
        .handleType = dma,
        .fd = fd,
    };
    VkMemoryAllocateInfo alloc = {
        .sType = VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO,
        .allocationSize = req.size,
    };
    VkMemoryPropertyFlags flags = VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT;
    if (fd >= 0) {
        PFN_vkGetMemoryFdPropertiesKHR properties = (PFN_vkGetMemoryFdPropertiesKHR)
            vkGetDeviceProcAddr(device, "vkGetMemoryFdPropertiesKHR");
        VkMemoryFdPropertiesKHR props = { .sType = VK_STRUCTURE_TYPE_MEMORY_FD_PROPERTIES_KHR };
        CHECK(properties(device, dma, fd, &props));
        req.memoryTypeBits &= props.memoryTypeBits;
        off_t bytes = lseek(fd, 0, SEEK_END);
        if (bytes < 0 || (VkDeviceSize)bytes < req.size) {
            fprintf(stderr, "Insufficient scanout memory (%ld, need %lu)\n", bytes, req.size);
            exit(EXIT_FAILURE);
        }
        alloc.allocationSize = bytes;
        alloc.pNext = &imported;
        flags = 0;
    }
    VkPhysicalDeviceMemoryProperties types;
    vkGetPhysicalDeviceMemoryProperties(gpu, &types);
    for (uint32_t i = 0; i < types.memoryTypeCount; ++i) {
        if (!(req.memoryTypeBits & (1u << i)) || (types.memoryTypes[i].propertyFlags & flags) != flags)
            continue;
        alloc.memoryTypeIndex = i;
        CHECK(vkAllocateMemory(device, &alloc, NULL, &result.memory));
        CHECK(vkBindBufferMemory(device, result.handle, result.memory, 0));
        return result;
    }
    fprintf(stderr, "No compatible memory type for fd %d\n", fd);
    exit(EXIT_FAILURE);
}

int main(int argc, char **argv) {
    if (argc != 3)
        return EXIT_FAILURE;
    int fd = atoi(argv[1]);
    size_t size = strtoull(argv[2], NULL, 10);
    VkApplicationInfo app = { .sType = VK_STRUCTURE_TYPE_APPLICATION_INFO, .apiVersion = VK_API_VERSION_1_3 };
    VkInstanceCreateInfo create = { .sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO, .pApplicationInfo = &app };
    VkInstance instance;
    CHECK(vkCreateInstance(&create, NULL, &instance));
    VkPhysicalDevice gpu = venus(instance);
    uint32_t family = graphics_queue(gpu);
    float priority = 1.0f;
    VkDeviceQueueCreateInfo graphics = {
        .sType = VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO,
        .queueFamilyIndex = family, .queueCount = 1, .pQueuePriorities = &priority,
    };
    const char *extensions[] = {
        VK_KHR_EXTERNAL_MEMORY_FD_EXTENSION_NAME,
        VK_EXT_EXTERNAL_MEMORY_DMA_BUF_EXTENSION_NAME,
        VK_EXT_QUEUE_FAMILY_FOREIGN_EXTENSION_NAME,
    };
    VkDeviceCreateInfo setup = {
        .sType = VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO,
        .queueCreateInfoCount = 1, .pQueueCreateInfos = &graphics,
        .enabledExtensionCount = 3, .ppEnabledExtensionNames = extensions,
    };
    VkDevice device;
    CHECK(vkCreateDevice(gpu, &setup, NULL, &device));
    VkQueue queue;
    vkGetDeviceQueue(device, family, 0, &queue);
    struct buffer src = buffer(gpu, device, size, fd);
    struct buffer dst = buffer(gpu, device, size, -1);
    VkCommandPoolCreateInfo pool_info = {
        .sType = VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO, .queueFamilyIndex = family,
    };
    VkCommandPool pool;
    CHECK(vkCreateCommandPool(device, &pool_info, NULL, &pool));
    VkCommandBufferAllocateInfo allocate = {
        .sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO, .commandPool = pool, .commandBufferCount = 1,
    };
    VkCommandBuffer cmd;
    CHECK(vkAllocateCommandBuffers(device, &allocate, &cmd));
    VkCommandBufferBeginInfo begin = {
        .sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO, .flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT,
    };
    CHECK(vkBeginCommandBuffer(cmd, &begin));
    VkBufferMemoryBarrier acquire = {
        .sType = VK_STRUCTURE_TYPE_BUFFER_MEMORY_BARRIER,
        .srcQueueFamilyIndex = VK_QUEUE_FAMILY_FOREIGN_EXT, .dstQueueFamilyIndex = family,
        .dstAccessMask = VK_ACCESS_TRANSFER_READ_BIT, .buffer = src.handle, .size = size,
    };
    vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
                         0, 0, NULL, 1, &acquire, 0, NULL);
    VkBufferCopy region = { .size = size };
    vkCmdCopyBuffer(cmd, src.handle, dst.handle, 1, &region);
    VkBufferMemoryBarrier release = {
        .sType = VK_STRUCTURE_TYPE_BUFFER_MEMORY_BARRIER,
        .srcQueueFamilyIndex = family, .dstQueueFamilyIndex = VK_QUEUE_FAMILY_FOREIGN_EXT,
        .srcAccessMask = VK_ACCESS_TRANSFER_READ_BIT, .buffer = src.handle, .size = size,
    };
    VkMemoryBarrier ready = {
        .sType = VK_STRUCTURE_TYPE_MEMORY_BARRIER,
        .srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT, .dstAccessMask = VK_ACCESS_HOST_READ_BIT,
    };
    vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_HOST_BIT,
                         0, 1, &ready, 1, &release, 0, NULL);
    CHECK(vkEndCommandBuffer(cmd));
    VkSubmitInfo submit = { .sType = VK_STRUCTURE_TYPE_SUBMIT_INFO, .commandBufferCount = 1, .pCommandBuffers = &cmd };
    CHECK(vkQueueSubmit(queue, 1, &submit, VK_NULL_HANDLE));
    CHECK(vkQueueWaitIdle(queue));
    void *pixels;
    CHECK(vkMapMemory(device, dst.memory, 0, size, 0, &pixels));
    int ok = fwrite(pixels, 1, size, stdout) == size && fflush(stdout) == 0;
    vkUnmapMemory(device, dst.memory);
    vkDestroyCommandPool(device, pool, NULL);
    vkDestroyBuffer(device, src.handle, NULL);
    vkDestroyBuffer(device, dst.handle, NULL);
    vkFreeMemory(device, src.memory, NULL);
    vkFreeMemory(device, dst.memory, NULL);
    vkDestroyDevice(device, NULL);
    vkDestroyInstance(instance, NULL);
    return ok ? EXIT_SUCCESS : EXIT_FAILURE;
}
