import { FastifyRequest, FastifyReply } from 'fastify';
import { QuotationService } from './quotation.service';
import { 
  createQuotationSchema, 
  updateQuotationSchema, 
  listQuotationsSchema,
  lineItemSchema,
  CreateQuotationRequest,
  UpdateQuotationRequest,
  ListQuotationsQuery,
  LineItemRequest 
} from './quotation.schemas';
import { handleError } from '../../common/errors';
import { appLogger } from '../../common/logger';

export class QuotationController {
  private quotationService: QuotationService;

  constructor() {
    this.quotationService = new QuotationService();
  }

  // POST /quotations
  async createQuotation(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const quotationData = createQuotationSchema.parse(request.body);
      const quotation = await this.quotationService.createQuotation(quotationData);

      reply.status(201).send(quotation);
    } catch (error) {
      handleError(error, reply);
    }
  }

  // GET /quotations
  async listQuotations(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const query = listQuotationsSchema.parse(request.query);
      const result = await this.quotationService.listQuotations(query);

      reply.status(200).send(result);
    } catch (error) {
      handleError(error, reply);
    }
  }

  // GET /quotations/:id
  async getQuotation(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id } = request.params;
      const quotation = await this.quotationService.getQuotationById(id);

      reply.status(200).send(quotation);
    } catch (error) {
      handleError(error, reply);
    }
  }

  // PATCH /quotations/:id
  async updateQuotation(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id } = request.params;
      const updateData = updateQuotationSchema.parse(request.body);
      
      const quotation = await this.quotationService.updateQuotation(id, updateData);

      reply.status(200).send(quotation);
    } catch (error) {
      handleError(error, reply);
    }
  }

  // DELETE /quotations/:id
  async deleteQuotation(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id } = request.params;
      await this.quotationService.deleteQuotation(id);

      reply.status(200).send({
        message: 'Quotation deleted successfully',
      });
    } catch (error) {
      handleError(error, reply);
    }
  }

  // POST /quotations/:id/finalize
  async finalizeQuotation(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id } = request.params;
      const quotation = await this.quotationService.finalizeQuotation(id);

      reply.status(200).send({
        message: 'Quotation finalized successfully',
        quotation,
      });
    } catch (error) {
      handleError(error, reply);
    }
  }

  // POST /quotations/:id/items
  async addLineItem(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id } = request.params;
      const itemData = lineItemSchema.parse(request.body);
      
      const quotation = await this.quotationService.addLineItem(id, itemData);

      reply.status(200).send({
        message: 'Line item added successfully',
        quotation,
      });
    } catch (error) {
      handleError(error, reply);
    }
  }

  // PATCH /quotations/:id/items/:index
  async updateLineItem(request: FastifyRequest<{ Params: { id: string; index: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id, index } = request.params;
      const itemIndex = parseInt(index, 10);
      
      if (isNaN(itemIndex) || itemIndex < 0) {
        reply.status(400).send({
          error: {
            code: 'INVALID_INDEX',
            message: 'Invalid line item index',
          },
        });
        return;
      }

      const updates = lineItemSchema.partial().parse(request.body);
      
      // Filter out undefined values to satisfy exactOptionalPropertyTypes
      const filteredUpdates = Object.fromEntries(
        Object.entries(updates).filter(([_, value]) => value !== undefined)
      );
      
      const quotation = await this.quotationService.updateLineItem(id, itemIndex, filteredUpdates);

      reply.status(200).send({
        message: 'Line item updated successfully',
        quotation,
      });
    } catch (error) {
      handleError(error, reply);
    }
  }

  // DELETE /quotations/:id/items/:index
  async removeLineItem(request: FastifyRequest<{ Params: { id: string; index: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id, index } = request.params;
      const itemIndex = parseInt(index, 10);
      
      if (isNaN(itemIndex) || itemIndex < 0) {
        reply.status(400).send({
          error: {
            code: 'INVALID_INDEX',
            message: 'Invalid line item index',
          },
        });
        return;
      }

      const quotation = await this.quotationService.removeLineItem(id, itemIndex);

      reply.status(200).send({
        message: 'Line item removed successfully',
        quotation,
      });
    } catch (error) {
      handleError(error, reply);
    }
  }

  // POST /quotations/:id/duplicate
  async duplicateQuotation(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id } = request.params;
      const duplicateQuotation = await this.quotationService.duplicateQuotation(id);

      reply.status(201).send({
        message: 'Quotation duplicated successfully',
        quotation: duplicateQuotation,
      });
    } catch (error) {
      handleError(error, reply);
    }
  }

  // GET /quotations/stats
  async getQuotationStats(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const stats = await this.quotationService.getQuotationStats();

      reply.status(200).send(stats);
    } catch (error) {
      handleError(error, reply);
    }
  }
}
