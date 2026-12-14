import assert from 'node:assert/strict';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { PolicyValidator } from '../../../dist/policy-engine/block-validators/policy-validator.js';
import { ModuleValidator } from '../../../dist/policy-engine/block-validators/module-validator.js';
import { ToolValidator } from '../../../dist/policy-engine/block-validators/tool-validator.js';

const POSITION_ERROR = 'Roles block must be a direct child of the root container';
const CONTAINER_ERROR = 'Roles block is not allowed inside a module or tool';

const block = (id, blockType, permissions, children = []) => ({
    id,
    tag: `${id}_tag`,
    blockType,
    permissions,
    children
});

const rolesBlock = (id = 'choose_role') => ({
    ...block(id, 'policyRolesBlock', ['NO_ROLE']),
    roles: ['Requester']
});

const policy = (rootChildren) => ({
    topicId: '0.0.1',
    policyTokens: [],
    policyTopics: [],
    policyGroups: [],
    policyRoles: ['Requester'],
    config: block('root', 'interfaceContainerBlock', ['ANY_ROLE'], rootChildren)
});

const validatePolicy = async (config, isDryRun = false) => {
    const validator = new PolicyValidator(config, isDryRun);
    await validator.build(config);
    await validator.validate();
    return validator.getSerializedErrors();
};

const errorsOf = (result, id) => result.blocks.find((item) => item.id === id).errors;

const hasContainerError = (result, id) => errorsOf(result, id).includes(CONTAINER_ERROR);

const toolBlock = (id, messageId) => ({ ...block(id, 'tool', []), messageId, hash: `${messageId}_hash` });

const statusMatches = (filter, status) => {
    if (filter === undefined) {
        return true;
    }
    if (filter && Array.isArray(filter.$in)) {
        return filter.$in.includes(status);
    }
    return filter === status;
};

describe('@unit Roles block position', () => {
    let originalGetSchemas;
    let originalGetTool;
    let originalGetArtifact;
    let storedTools;
    let toolLookups;

    const storeTool = (messageId, children, status = 'PUBLISHED') => {
        storedTools.push({
            messageId,
            hash: `${messageId}_hash`,
            status,
            topicId: '0.0.2',
            config: block(`${messageId}_root`, 'tool', [], children)
        });
    };

    before(() => {
        originalGetSchemas = DatabaseServer.getSchemas;
        originalGetTool = DatabaseServer.getTool;
        originalGetArtifact = DatabaseServer.getArtifact;
    });

    beforeEach(() => {
        storedTools = [];
        toolLookups = 0;
        DatabaseServer.getSchemas = async () => [];
        DatabaseServer.getArtifact = originalGetArtifact;
        DatabaseServer.getTool = async (filter) => {
            toolLookups++;
            if (toolLookups > 50) {
                throw new Error('tool lookup loop');
            }
            return storedTools.find((tool) =>
                tool.messageId === filter.messageId &&
                tool.hash === filter.hash &&
                statusMatches(filter.status, tool.status)
            ) ?? null;
        };
    });

    after(() => {
        DatabaseServer.getSchemas = originalGetSchemas;
        DatabaseServer.getTool = originalGetTool;
        DatabaseServer.getArtifact = originalGetArtifact;
    });

    it('accepts a roles block that is a direct child of the root', async () => {
        const result = await validatePolicy(policy([
            rolesBlock(),
            block('requester_area', 'interfaceContainerBlock', ['Requester'])
        ]));

        assert.deepEqual(errorsOf(result, 'choose_role'), []);
        assert.equal(result.blocks.some((item) => !item.isValid), false);
        assert.equal(result.isValid, true);
    });

    it('rejects a roles block inside a container under the root', async () => {
        const result = await validatePolicy(policy([
            block('role_select', 'interfaceContainerBlock', ['NO_ROLE'], [rolesBlock()]),
            block('requester_area', 'interfaceContainerBlock', ['Requester'])
        ]));

        assert.deepEqual(errorsOf(result, 'choose_role'), [POSITION_ERROR]);
        assert.deepEqual(errorsOf(result, 'role_select'), []);
        assert.equal(result.blocks.some((item) => !item.isValid), true);
        assert.equal(result.isValid, false);
    });

    it('rejects a roles block two levels below the root', async () => {
        const result = await validatePolicy(policy([
            block('role_step', 'interfaceStepBlock', ['NO_ROLE'], [
                block('role_select', 'interfaceContainerBlock', ['NO_ROLE'], [rolesBlock()])
            ])
        ]));

        assert.deepEqual(errorsOf(result, 'choose_role'), [POSITION_ERROR]);
    });

    it('rejects a roles block that is the root itself', async () => {
        const config = policy([]);
        config.config = { ...rolesBlock(), id: 'root', tag: 'root_tag' };

        const result = await validatePolicy(config);

        assert.deepEqual(errorsOf(result, 'root'), [POSITION_ERROR]);
    });

    it('rejects a roles block inside a module', async () => {
        const config = block('module', 'module', [], [rolesBlock()]);
        const validator = new ModuleValidator(config);
        await validator.build(config);
        await validator.validate();

        const result = validator.getSerializedErrors();

        assert.deepEqual(errorsOf(result, 'choose_role'), [POSITION_ERROR]);
        assert.equal(result.isValid, false);
    });

    it('rejects a roles block inside a tool', async () => {
        const tool = { topicId: '0.0.1', config: block('tool', 'tool', [], [rolesBlock()]) };
        const validator = new ToolValidator(tool.config);
        await validator.build(tool);
        await validator.validate();

        const result = validator.getSerializedErrors();

        assert.deepEqual(errorsOf(result, 'choose_role'), [POSITION_ERROR]);
        assert.equal(result.isValid, false);
    });

    it('accepts a module and a tool without a roles block in a policy', async () => {
        storeTool('plain_tool', [block('tool_area', 'interfaceContainerBlock', [])]);

        const result = await validatePolicy(policy([
            rolesBlock(),
            block('module_block', 'module', [], [block('module_area', 'interfaceContainerBlock', [])]),
            toolBlock('tool_block', 'plain_tool')
        ]));

        assert.equal(hasContainerError(result, 'module_block'), false);
        assert.equal(hasContainerError(result, 'tool_block'), false);
        assert.equal(result.blocks.some((item) => !item.isValid), false);
        assert.equal(result.isValid, true);
    });

    it('rejects a module with a roles block on the module block of the policy', async () => {
        const result = await validatePolicy(policy([
            block('module_block', 'module', [], [
                block('module_area', 'interfaceContainerBlock', [], [rolesBlock()])
            ])
        ]));

        const moduleBlock = result.blocks.find((item) => item.id === 'module_block');
        assert.equal(moduleBlock.errors.includes(CONTAINER_ERROR), true);
        assert.equal(moduleBlock.isValid, false);
        assert.equal(result.isValid, false);
    });

    it('rejects a tool with a roles block on the tool block of the policy', async () => {
        storeTool('roles_tool', [rolesBlock()]);

        const result = await validatePolicy(policy([toolBlock('tool_block', 'roles_tool')]));

        const tool = result.blocks.find((item) => item.id === 'tool_block');
        assert.equal(tool.errors.includes(CONTAINER_ERROR), true);
        assert.equal(tool.isValid, false);
    });

    it('rejects a Dry Run tool with a roles block in a policy', async () => {
        storeTool('roles_tool', [rolesBlock()], 'DRY-RUN');

        const result = await validatePolicy(policy([toolBlock('tool_block', 'roles_tool')]));

        assert.equal(hasContainerError(result, 'tool_block'), true);
    });

    it('rejects a module whose nested tool has a roles block', async () => {
        storeTool('roles_tool', [rolesBlock()]);

        const result = await validatePolicy(policy([
            block('module_block', 'module', [], [toolBlock('inner_tool', 'roles_tool')])
        ]));

        assert.equal(hasContainerError(result, 'module_block'), true);
    });

    it('rejects a tool whose nested tool has a roles block', async () => {
        storeTool('roles_tool', [rolesBlock()]);
        storeTool('outer_tool', [toolBlock('inner_tool', 'roles_tool')]);

        const result = await validatePolicy(policy([toolBlock('tool_block', 'outer_tool')]));

        assert.equal(hasContainerError(result, 'tool_block'), true);
    });

    it('rejects a tool whose nested Dry Run tool has a roles block', async () => {
        storeTool('roles_tool', [rolesBlock()], 'DRY-RUN');
        storeTool('outer_tool', [toolBlock('inner_tool', 'roles_tool')]);

        const result = await validatePolicy(policy([toolBlock('tool_block', 'outer_tool')]));

        assert.equal(hasContainerError(result, 'tool_block'), true);
    });

    it('rejects a module whose nested module has a roles block', async () => {
        const result = await validatePolicy(policy([
            block('module_block', 'module', [], [
                block('inner_module', 'module', [], [rolesBlock()])
            ])
        ]));

        assert.equal(hasContainerError(result, 'module_block'), true);
    });

    it('rejects a module with a roles block that has no id', async () => {
        const withoutId = rolesBlock();
        delete withoutId.id;

        const result = await validatePolicy(policy([
            block('module_block', 'module', [], [withoutId])
        ]));

        assert.equal(hasContainerError(result, 'module_block'), true);
    });

    it('rejects a tool with a roles block that reuses another block id', async () => {
        storeTool('roles_tool', [
            block('shared_id', 'interfaceContainerBlock', []),
            rolesBlock('shared_id')
        ]);

        const result = await validatePolicy(policy([toolBlock('tool_block', 'roles_tool')]));

        assert.equal(hasContainerError(result, 'tool_block'), true);
    });

    it('rejects a module whose tool references share an id and only the first holds a roles block', async () => {
        storeTool('roles_tool', [rolesBlock()]);
        storeTool('plain_tool', [block('tool_area', 'interfaceContainerBlock', [])]);

        const result = await validatePolicy(policy([
            block('module_block', 'module', [], [
                toolBlock('same_ref', 'roles_tool'),
                toolBlock('same_ref', 'plain_tool')
            ])
        ]));

        assert.equal(hasContainerError(result, 'module_block'), true);
    });

    it('does not look into a tool whose hash does not match', async () => {
        storeTool('roles_tool', [rolesBlock()]);
        const reference = { ...toolBlock('tool_block', 'roles_tool'), hash: 'other_hash' };

        const result = await validatePolicy(policy([reference]));

        assert.equal(hasContainerError(result, 'tool_block'), false);
    });

    it('finishes validation when a Dry Run tool refers to itself', async () => {
        storeTool('self_tool', [toolBlock('self_ref', 'self_tool')], 'DRY-RUN');

        const result = await validatePolicy(policy([rolesBlock(), toolBlock('tool_block', 'self_tool')]));

        assert.equal(hasContainerError(result, 'tool_block'), false);
    });

    it('still finds a roles block after a tool refers to itself', async () => {
        storeTool('self_tool', [toolBlock('self_ref', 'self_tool'), rolesBlock()], 'DRY-RUN');

        const result = await validatePolicy(policy([toolBlock('tool_block', 'self_tool')]));

        assert.equal(hasContainerError(result, 'tool_block'), true);
    });

    it('finds a roles block in a cycle of two tools', async () => {
        storeTool('tool_a', [toolBlock('ref_b', 'tool_b')], 'DRY-RUN');
        storeTool('tool_b', [toolBlock('ref_a', 'tool_a'), rolesBlock()], 'DRY-RUN');

        const result = await validatePolicy(policy([toolBlock('tool_block', 'tool_a')]));

        assert.equal(hasContainerError(result, 'tool_block'), true);
    });

    it('ignores the inline children of a tool reference', async () => {
        storeTool('plain_tool', [block('tool_area', 'interfaceContainerBlock', [])]);
        const reference = { ...toolBlock('tool_block', 'plain_tool'), children: [rolesBlock()] };

        const result = await validatePolicy(policy([reference]));

        assert.equal(hasContainerError(result, 'tool_block'), false);
    });

    it('does not look into a nested tool with another status', async () => {
        storeTool('roles_tool', [rolesBlock()], 'PUBLISH_ERROR');
        storeTool('outer_tool', [toolBlock('inner_tool', 'roles_tool')]);

        const result = await validatePolicy(policy([toolBlock('tool_block', 'outer_tool')]));

        assert.equal(hasContainerError(result, 'tool_block'), false);
    });

    it('rejects a module with a roles block when the policy is validated for Dry Run', async () => {
        const result = await validatePolicy(policy([
            block('module_block', 'module', [], [rolesBlock()])
        ]), true);

        assert.equal(hasContainerError(result, 'module_block'), true);
    });

    it('rejects a module whose nested Dry Run tool has a roles block', async () => {
        storeTool('roles_tool', [rolesBlock()], 'DRY-RUN');

        const result = await validatePolicy(policy([
            block('module_block', 'module', [], [toolBlock('inner_tool', 'roles_tool')])
        ]));

        assert.equal(hasContainerError(result, 'module_block'), true);
    });

    it('rejects a tool whose nested module has a roles block', async () => {
        storeTool('outer_tool', [block('inner_module', 'module', [], [rolesBlock()])]);

        const result = await validatePolicy(policy([toolBlock('tool_block', 'outer_tool')]));

        assert.equal(hasContainerError(result, 'tool_block'), true);
    });

    it('keeps the position error when the artifact lookup fails', async () => {
        DatabaseServer.getArtifact = async () => {
            throw new Error('artifact lookup failed');
        };
        const nested = { ...rolesBlock(), artifacts: [{ uuid: 'artifact_1' }] };

        const result = await validatePolicy(policy([
            block('role_select', 'interfaceContainerBlock', ['NO_ROLE'], [nested])
        ]));

        assert.equal(errorsOf(result, 'choose_role').includes(POSITION_ERROR), true);
    });

    it('reads a published tool inside a published tool once', async () => {
        storeTool('plain_tool', [block('tool_area', 'interfaceContainerBlock', [])]);
        storeTool('outer_tool', [toolBlock('inner_tool', 'plain_tool')]);

        const result = await validatePolicy(policy([rolesBlock(), toolBlock('tool_block', 'outer_tool')]));

        assert.equal(result.isValid, true);
        assert.equal(toolLookups, 2);
    });

    it('reads a published tool inside a module once', async () => {
        storeTool('plain_tool', [block('tool_area', 'interfaceContainerBlock', [])]);

        const result = await validatePolicy(policy([
            rolesBlock(),
            block('module_block', 'module', [], [toolBlock('inner_tool', 'plain_tool')])
        ]));

        assert.equal(result.isValid, true);
        assert.equal(toolLookups, 1);
    });

    it('reads a published tool used in two modules once', async () => {
        storeTool('plain_tool', [block('tool_area', 'interfaceContainerBlock', [])]);

        await validatePolicy(policy([
            rolesBlock(),
            block('module_a', 'module', [], [toolBlock('tool_a', 'plain_tool')]),
            block('module_b', 'module', [], [toolBlock('tool_b', 'plain_tool')])
        ]));

        assert.equal(toolLookups, 1);
    });

    it('reads a published tool used at the root and in a module once in either order', async () => {
        storeTool('plain_tool', [block('tool_area', 'interfaceContainerBlock', [])]);
        const rootTool = toolBlock('root_tool', 'plain_tool');
        const moduleBlock = block('module_block', 'module', [], [toolBlock('inner_tool', 'plain_tool')]);

        await validatePolicy(policy([rolesBlock(), rootTool, moduleBlock]));
        assert.equal(toolLookups, 1);

        toolLookups = 0;
        await validatePolicy(policy([rolesBlock(), moduleBlock, rootTool]));
        assert.equal(toolLookups, 1);
    });

    it('reads each tool of a published, Dry Run, Dry Run chain once and finds the roles block', async () => {
        storeTool('tool_b', [rolesBlock()], 'DRY-RUN');
        storeTool('tool_a', [toolBlock('ref_b', 'tool_b')], 'DRY-RUN');
        storeTool('outer_tool', [toolBlock('ref_a', 'tool_a')]);

        const result = await validatePolicy(policy([toolBlock('tool_block', 'outer_tool')]));

        assert.equal(hasContainerError(result, 'tool_block'), true);
        assert.equal(toolLookups, 4);
    });

    it('reads a nested tool again for a new validation', async () => {
        storeTool('plain_tool', [block('tool_area', 'interfaceContainerBlock', [])]);
        const config = policy([
            rolesBlock(),
            block('module_block', 'module', [], [toolBlock('inner_tool', 'plain_tool')])
        ]);

        await validatePolicy(config);
        await validatePolicy(config);

        assert.equal(toolLookups, 2);
    });
});
